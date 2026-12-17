/**
 * Minimal HTTPS GET shared by the snapshot scripts.
 *
 * The site never talks to GitHub at runtime: these scripts run locally, write a
 * committed JSON snapshot, and `scripts/sync.cjs` renders from that. So the only
 * network code in the repo lives here, and it stays dependency-free.
 *
 * A local proxy is honoured through HTTPS_PROXY (HTTP CONNECT tunnel), because
 * GitHub is not directly reachable from every network.
 */
const http = require('node:http');
const https = require('node:https');
const tls = require('node:tls');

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

    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    if (!proxy) {
      request({ host: target.hostname, path: `${target.pathname}${target.search}`, timeout });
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
          timeout,
        });
      });
    });
    connect.on('timeout', () => connect.destroy(new Error('proxy connection timed out')));
    connect.on('error', reject);
    connect.end();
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

    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    if (!proxy) {
      request({ host: target.hostname, path: `${target.pathname}${target.search}`, timeout });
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
          timeout,
        });
      });
    });
    connect.on('timeout', () => connect.destroy(new Error('proxy connection timed out')));
    connect.on('error', reject);
    connect.end();
  });
}

module.exports = { get, getStatus, UA };
