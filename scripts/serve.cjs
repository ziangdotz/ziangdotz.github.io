#!/usr/bin/env node
/**
 * Local preview server with a contribution refresh endpoint.
 *
 *   node scripts/serve.cjs                 # http://127.0.0.1:8000/
 *   node scripts/serve.cjs --port 8080
 *   PORT=8080 node scripts/serve.cjs
 *
 * Replaces `python -m http.server`: it serves the repository root (so both the
 * source homepage and rendered pages are reachable) and adds one endpoint,
 * `POST /__refresh`, that runs `contributions.cjs` → `repos.cjs` → `sync.cjs` → `build.cjs`.
 * The homepage refresh button calls it while previewing locally.
 *
 * Security: the server listens on loopback only, rejects non-loopback Host
 * headers and cross-origin requests, and only accepts POST on the refresh
 * endpoint. The fetch script inherits the environment, so `HTTPS_PROXY` works
 * the same way as running `npm run contributions` directly. A failed fetch
 * leaves the committed snapshot untouched and returns the error as JSON.
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const HOST = '127.0.0.1';
const DEFAULT_PORT = 8000;
const REFRESH_PATH = '/__refresh';
const STEP_TIMEOUT_MS = 120000;

const STEPS = [
  ['contributions', 'contributions.cjs'],
  ['repos', 'repos.cjs'],
  ['sync', 'sync.cjs'],
  ['build', 'build.cjs'],
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json',
};

function runStep(file) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(__dirname, file)],
      {
        cwd: ROOT,
        env: process.env,
        timeout: STEP_TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error ? error.code ?? null : 0,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || '').trim(),
          message: error ? String(error.message || '') : '',
        });
      }
    );
  });
}

function firstLine(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) || '';
}

/** Run contributions → repos → sync → build in order; stop at the first failure. */
async function runRefresh() {
  const steps = [];

  for (const [name, file] of STEPS) {
    const result = await runStep(file);
    const output = (result.stderr || result.stdout).slice(-2000);
    steps.push({ name, ok: result.ok, output });
    if (!result.ok) {
      const detail = firstLine(result.stderr || result.stdout || result.message);
      return {
        ok: false,
        step: name,
        error: detail || `${name} failed (exit ${result.code ?? 'unknown'})`,
        steps,
      };
    }
  }

  return { ok: true, steps };
}

/** True when the Host header names this machine's loopback interface. */
function isLoopbackHost(hostHeader) {
  if (!hostHeader) return false;
  return /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(String(hostHeader).trim());
}

/**
 * Same-origin guard for the refresh endpoint. A browser sends `Origin` on
 * POST and `Sec-Fetch-Site` on modern engines; curl has neither. Requiring a
 * loopback Host also blocks DNS-rebinding requests from a public hostname.
 */
function sameOrigin(req) {
  const host = req.headers.host;
  if (!isLoopbackHost(host)) return false;

  const origin = req.headers.origin;
  if (origin && origin !== `http://${host}`) return false;

  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;

  return true;
}

function sendText(res, status, message, extraHeaders = {}) {
  const body = `${message}\n`;
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

/** Map a URL pathname to a file under ROOT, refusing traversal and dotfiles. */
function resolveTarget(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return { status: 403 };

  const segments = decoded.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '..' || segment === '.')) {
    return { status: 403 };
  }
  if (segments.some((segment) => segment.startsWith('.') || segment === 'node_modules')) {
    return { status: 404 };
  }

  const target = path.resolve(ROOT, ...segments);
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return { status: 403 };
  return { target };
}

function handleStatic(req, res, pathname, search) {
  const resolved = resolveTarget(pathname);
  if (resolved.status === 400) return sendText(res, 400, 'Bad request');
  if (resolved.status === 403) return sendText(res, 403, 'Forbidden');
  if (resolved.status === 404) return sendText(res, 404, 'Not found');

  let target = resolved.target;
  let info;
  try {
    info = fs.statSync(target);
  } catch {
    return sendText(res, 404, 'Not found');
  }

  if (info.isDirectory()) {
    if (!pathname.endsWith('/')) {
      res.writeHead(301, {
        Location: `${pathname}/${search}`,
        'Cache-Control': 'no-store',
      });
      return res.end();
    }
    target = path.join(target, 'index.html');
    try {
      info = fs.statSync(target);
    } catch {
      return sendText(res, 404, 'Not found');
    }
  }

  if (!info.isFile()) return sendText(res, 404, 'Not found');

  const type = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();

  const stream = fs.createReadStream(target);
  stream.on('error', () => {
    if (!res.headersSent) sendText(res, 500, 'Read error');
    else res.destroy();
  });
  stream.pipe(res);
}

function createServer(options = {}) {
  const refresh = typeof options.refresh === 'function' ? options.refresh : runRefresh;
  let running = null;

  return http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      return sendText(res, 400, 'Bad request');
    }

    if (url.pathname === REFRESH_PATH) {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return sendJson(res, 405, { ok: false, error: 'method not allowed' });
      }
      if (!sameOrigin(req)) {
        return sendJson(res, 403, { ok: false, error: 'forbidden' });
      }
      if (running) {
        return sendJson(res, 409, { ok: false, error: 'refresh already running' });
      }

      req.resume();
      running = Promise.resolve()
        .then(() => refresh())
        .then((result) => {
          sendJson(res, result && result.ok ? 200 : 502, result);
        })
        .catch((error) => {
          sendJson(res, 500, { ok: false, error: error?.message || String(error) });
        })
        .finally(() => {
          running = null;
        });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return sendText(res, 405, 'Method not allowed');
    }
    handleStatic(req, res, url.pathname, url.search);
  });
}

function start() {
  const args = process.argv.slice(2);
  let port = Number(process.env.PORT || DEFAULT_PORT);
  const flag = args.indexOf('--port');
  if (flag !== -1 && args[flag + 1] !== undefined) port = Number(args[flag + 1]);

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid port: ${flag === -1 ? process.env.PORT : args[flag + 1]}`);
    process.exit(1);
  }

  const server = createServer();
  server.on('error', (error) => {
    console.error(`Could not start the preview server: ${error.message}`);
    process.exit(1);
  });
  server.listen(port, HOST, () => {
    const actual = server.address().port;
    console.log(`Serving ${ROOT} at http://${HOST}:${actual}/`);
    console.log(`POST ${REFRESH_PATH} runs contributions → repos → sync → build.`);
  });
}

if (require.main === module) start();

module.exports = {
  HOST,
  REFRESH_PATH,
  STEPS,
  createServer,
  runRefresh,
  isLoopbackHost,
  sameOrigin,
};
