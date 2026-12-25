/**
 * Minimal HTTPS GET shared by the snapshot scripts.
 *
 * The site never talks to GitHub at runtime: these scripts run locally, write a
 * committed JSON snapshot, and `scripts/sync.cjs` renders from that. So the only
 * network code in the repo lives here, and it stays dependency-free.
 *
 * A local proxy is honoured through HTTPS_PROXY (HTTP CONNECT tunnel), because
 * GitHub is not directly reachable from every network. When no proxy env var is
 * set, the operating system's manual proxy (Windows Internet Settings, macOS
 * `scutil --proxy`) is used so the local refresh button works for people who
 * rely on a system-wide proxy.
 */
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');
const { execFileSync } = require('node:child_process');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Hands an already-negotiated TLS tunnel socket to https.request. */
class TunnelAgent extends https.Agent {
  constructor(socket) {
    super({ keepAlive: false });
    this.tunnel = socket;
  }

  createConnection() {
    return this.tunnel;
  }
}

function withScheme(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
}

/** Pick the HTTPS proxy out of a Windows `ProxyServer` value. */
function parseWindowsProxy(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (!text.includes('=')) return withScheme(text);

  const entries = new Map();
  for (const part of text.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    entries.set(part.slice(0, index).trim().toLowerCase(), part.slice(index + 1).trim());
  }
  return withScheme(entries.get('https') || entries.get('http') || '');
}

/** Pick the HTTPS proxy out of the output of macOS `scutil --proxy`. */
function parseMacProxy(output) {
  const values = {};
  for (const line of String(output || '').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z]+)\s*:\s*(.+?)\s*$/);
    if (match) values[match[1]] = match[2];
  }
  const pick = (enable, host, port) => {
    if (values[enable] !== '1' || !values[host]) return '';
    return withScheme(`${values[host]}:${values[port] || 80}`);
  };
  return pick('HTTPSEnable', 'HTTPSProxy', 'HTTPSPort') || pick('HTTPEnable', 'HTTPProxy', 'HTTPPort');
}

function windowsProxy() {
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
    const output = execFileSync('reg', ['query', key], {
      encoding: 'utf8',
      timeout: 2000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (!/^\s*ProxyEnable\s+REG_DWORD\s+0x1\b/im.test(output)) return '';
    const server = output.match(/^\s*ProxyServer\s+REG_SZ\s+(.+?)\s*$/im)?.[1] || '';
    return parseWindowsProxy(server);
  } catch {
    return '';
  }
}

function macProxy() {
  try {
    const output = execFileSync('scutil', ['--proxy'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return parseMacProxy(output);
  } catch {
    return '';
  }
}

/**
 * Resolve the proxy for HTTPS requests: explicit env vars win, then the OS
 * system proxy. Exported for tests; production calls pass no arguments.
 */
function resolveProxy(env, platform) {
  const source = env || process.env;
  const system = platform || process.platform;
  let proxy = source.HTTPS_PROXY || source.https_proxy || source.ALL_PROXY || source.all_proxy || '';
  proxy = String(proxy).trim();

  if (!proxy) {
    if (system === 'win32') proxy = windowsProxy();
    else if (system === 'darwin') proxy = macProxy();
  }

  return proxy;
}

/** Open an HTTP CONNECT tunnel through `proxy` to `target`. */
function openTunnel(proxy, target, resolve, reject) {
  let proxyUrl;
  try {
    proxyUrl = new URL(withScheme(proxy));
  } catch {
    reject(new Error(`invalid proxy URL: ${proxy}`));
    return;
  }

  const secure = proxyUrl.protocol === 'https:';
  const authority = `${target.hostname}:${target.port || 443}`;
  const connect = (secure ? https : http).request({
    host: proxyUrl.hostname,
    port: proxyUrl.port || (secure ? 443 : 80),
    method: 'CONNECT',
    path: authority,
    headers: { Host: authority },
    timeout: 20000,
  });

  connect.on('connect', (response, socket) => {
    if (response.statusCode !== 200) {
      socket.destroy();
      reject(new Error(`proxy CONNECT responded ${response.statusCode}`));
      return;
    }
    const tunnel = tls.connect({ socket, servername: target.hostname });
    tunnel.once('error', reject);
    tunnel.once('secureConnect', () => resolve(tunnel));
  });
  connect.on('timeout', () => connect.destroy(new Error('proxy connection timed out')));
  connect.on('error', reject);
  connect.end();
}

function get(url, options = {}) {
  const { headers = {}, redirects = 0, timeout = 30000 } = options;
  if (redirects > 3) return Promise.reject(new Error('too many redirects'));

  const target = new URL(url);
  const requestHeaders = {
    'User-Agent': UA,
    'Accept-Language': 'en-US,en;q=0.9',
    ...headers,
  };

  return new Promise((resolve, reject) => {
    const collect = (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        get(new URL(response.headers.location, target).href, { ...options, redirects: redirects + 1 })
          .then(resolve, reject);
        return;
      }
      const chunks = [];
      response.setEncoding('utf8');
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        const body = chunks.join('');
        if (response.statusCode !== 200) {
          reject(new Error(`${target.host} responded ${response.statusCode}`));
          return;
        }
        resolve(body);
      });
      response.on('error', reject);
    };

    const request = (requestOptions) => {
      const req = https.request({ ...requestOptions, headers: requestHeaders, method: 'GET' }, collect);
      req.on('timeout', () => req.destroy(new Error('request timed out')));
      req.on('error', reject);
      req.end();
    };

    const proxy = resolveProxy();
    if (!proxy) {
      request({ host: target.hostname, path: `${target.pathname}${target.search}`, timeout });
      return;
    }

    openTunnel(
      proxy,
      target,
      (socket) => {
        request({
          host: target.hostname,
          path: `${target.pathname}${target.search}`,
          agent: new TunnelAgent(socket),
          timeout,
        });
      },
      reject
    );
  });
}

/**
 * Like get(), but resolves with `{ status, body }` for any 2xx and lets 202
 * through: GitHub answers 202 for statistics it has not computed yet.
 */
function getStatus(url, options = {}) {
  const { headers = {}, timeout = 30000 } = options;
  const target = new URL(url);
  const requestHeaders = {
    'User-Agent': UA,
    'Accept-Language': 'en-US,en;q=0.9',
    ...headers,
  };

  return new Promise((resolve, reject) => {
    const collect = (response) => {
      const chunks = [];
      response.setEncoding('utf8');
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, body: chunks.join('') }));
      response.on('error', reject);
    };

    const request = (requestOptions) => {
      const req = https.request({ ...requestOptions, headers: requestHeaders, method: 'GET' }, collect);
      req.on('timeout', () => req.destroy(new Error('request timed out')));
      req.on('error', reject);
      req.end();
    };

    const proxy = resolveProxy();
    if (!proxy) {
      request({ host: target.hostname, path: `${target.pathname}${target.search}`, timeout });
      return;
    }

    openTunnel(
      proxy,
      target,
      (socket) => {
        request({
          host: target.hostname,
          path: `${target.pathname}${target.search}`,
          agent: new TunnelAgent(socket),
          timeout,
        });
      },
      reject
    );
  });
}

module.exports = {
  get,
  getStatus,
  UA,
  resolveProxy,
  parseWindowsProxy,
  parseMacProxy,
};
