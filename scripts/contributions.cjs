#!/usr/bin/env node
/**
 * Refresh the committed GitHub contribution snapshot used by the homepage.
 *
 *   node scripts/contributions.cjs                     # fetch from github.com
 *   HTTPS_PROXY=http://127.0.0.1:7890 node scripts/contributions.cjs
 *   node scripts/contributions.cjs --file dump.html    # parse a saved page
 *
 * The site never calls GitHub at runtime: this script writes the committed
 * snapshot `assets/data/contributions.json`, and `scripts/sync.cjs` renders
 * the hero card from it during `npm run build`. Generated HTML is build output
 * and is not committed; CI stays offline.
 *
 * GitHub's calendar markup is scraped, so a layout change on their side shows
 * up as a loud parse failure here instead of a silently empty graph.
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

const USER = 'ziangdotz';
const SOURCE = `https://github.com/users/${USER}/contributions`;
const OUTPUT = 'assets/data/contributions.json';
const root = path.join(__dirname, '..');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const argv = process.argv.slice(2);
const fileFlag = argv.indexOf('--file');
const localFile = fileFlag === -1 ? null : argv[fileFlag + 1];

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

/** Minimal GET with optional HTTP CONNECT tunnelling for a local proxy. */
function get(url, redirects = 0) {
  if (redirects > 3) return Promise.reject(new Error('too many redirects'));

  const target = new URL(url);
  const headers = {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  return new Promise((resolve, reject) => {
    const collect = (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        get(new URL(response.headers.location, target).href, redirects + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`${target.host} responded ${response.statusCode}`));
        return;
      }
      const chunks = [];
      response.setEncoding('utf8');
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve(chunks.join('')));
      response.on('error', reject);
    };

    const request = (options) => {
      const req = https.request({ ...options, headers, method: 'GET' }, collect);
      req.on('timeout', () => req.destroy(new Error('request timed out')));
      req.on('error', reject);
      req.end();
    };

    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    if (!proxy) {
      request({ host: target.hostname, path: `${target.pathname}${target.search}`, timeout: 30000 });
      return;
    }

    const proxyUrl = new URL(proxy);
    const connect = http.request({
      host: proxyUrl.hostname,
      port: proxyUrl.port || 80,
      method: 'CONNECT',
      path: `${target.hostname}:${target.port || 443}`,
      headers: { Host: `${target.hostname}:${target.port || 443}` },
      timeout: 20000,
    });
    connect.on('connect', (response, socket) => {
      if (response.statusCode !== 200) {
        socket.destroy();
        reject(new Error(`proxy CONNECT responded ${response.statusCode}`));
        return;
      }
      const secure = tls.connect({ socket, servername: target.hostname });
      secure.once('error', reject);
      secure.once('secureConnect', () => {
        request({
          host: target.hostname,
          path: `${target.pathname}${target.search}`,
          agent: new TunnelAgent(secure),
          timeout: 30000,
        });
      });
    });
    connect.on('timeout', () => connect.destroy(new Error('proxy connection timed out')));
    connect.on('error', reject);
    connect.end();
  });
}

function decode(text) {
  return text
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'");
}

function parse(html, fetched) {
  const tips = new Map();
  for (const match of html.matchAll(
    /<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g
  )) {
    tips.set(match[1], decode(match[2]).trim());
  }

  const days = [];
  for (const match of html.matchAll(/<td\b[^>]*>/g)) {
    const tag = match[0];
    const date = tag.match(/\bdata-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const level = tag.match(/\bdata-level="([0-4])"/)?.[1];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    if (!date || level === undefined || !id) continue;

    const tip = tips.get(id) || '';
    const count = Number(tip.match(/^(\d+)\s+contributions?\b/)?.[1] || 0);
    days.push([date, Number(level), count]);
  }

  if (days.length < 7) throw new Error('no contribution cells found; GitHub markup changed?');
  days.sort((a, b) => a[0].localeCompare(b[0]));

  const total = days.reduce((sum, day) => sum + day[2], 0);
  const heading = html.match(
    /id="js-contribution-activity-description"[\s\S]*?<\/h2>/
  )?.[0];
  const stated = Number(heading?.replace(/<[^>]+>/g, ' ').match(/(\d+)\s+contributions?/)?.[1]);
  if (Number.isFinite(stated) && stated !== total) {
    throw new Error(`calendar says ${stated} contributions but the cells add up to ${total}`);
  }

  return { source: SOURCE, fetched, days };
}

async function main() {
  const today = new Date();
  const fetched = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;

  const html = localFile ? fs.readFileSync(localFile, 'utf8') : await get(SOURCE);
  const data = parse(html, fetched);
  const target = path.join(root, OUTPUT);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  /* One day per line: diff-friendly and still valid JSON. */
  const days = data.days.map((day) => `    ${JSON.stringify(day)}`).join(',\n');
  const json = `{\n  "source": ${JSON.stringify(data.source)},\n  "fetched": ${JSON.stringify(
    data.fetched
  )},\n  "days": [\n${days}\n  ]\n}\n`;
  fs.writeFileSync(target, json, 'utf8');
  console.log(
    `Wrote ${OUTPUT}: ${data.days.length} days ` +
      `(${data.days[0][0]} → ${data.days.at(-1)[0]}), fetched ${data.fetched}.`
  );
}

main().catch((error) => {
  console.error(`Could not refresh ${OUTPUT}: ${error.message}`);
  console.error(
    'Save https://github.com/users/ziangdotz/contributions as HTML and run ' +
      '`node scripts/contributions.cjs --file <path>` instead.'
  );
  process.exit(1);
});
