#!/usr/bin/env node
/**
 * Refresh the committed GitHub contribution snapshot used by the homepage.
 *
 *   node scripts/contributions.cjs                     # fetch from github.com
 *   HTTPS_PROXY=http://127.0.0.1:7890 node scripts/contributions.cjs
 *   node scripts/contributions.cjs --file dump.html    # parse a saved page
 *
 * Without HTTPS_PROXY/ALL_PROXY the shared HTTP client falls back to the
 * operating system's manual proxy settings, so the local refresh button works
 * for machines that reach GitHub only through a system-wide proxy.
 *
 * The site never calls GitHub at runtime: this script writes the committed
 * snapshot `assets/data/contributions.json`, and `scripts/sync.cjs` renders
 * the hero card from it during `npm run build`. Generated HTML is build output
 * and is not committed. The scheduled deploy workflow runs this before build
 * to publish fresh data; nothing is committed back, and push/PR CI stays
 * offline. On failure the existing snapshot is left untouched, so the deploy
 * falls back to it instead of publishing an empty graph.
 *
 * GitHub's calendar markup is scraped, so a layout change on their side shows
 * up as a loud parse failure here instead of a silently empty graph.
 */
const fs = require('node:fs');
const path = require('node:path');
const { get: getText } = require('./lib/http.cjs');

const USER = 'ziangdotz';
const SOURCE = `https://github.com/users/${USER}/contributions`;
const OUTPUT = 'assets/data/contributions.json';
const root = path.join(__dirname, '..');

const argv = process.argv.slice(2);
const fileFlag = argv.indexOf('--file');
const localFile = fileFlag === -1 ? null : argv[fileFlag + 1];

/** HTML fetch through the shared client (proxy-aware, dependency-free). */
function get(url) {
  return getText(url, {
    headers: { Accept: 'text/html,application/xhtml+xml' },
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

/**
 * Serialize the snapshot deterministically: one day per line, LF endings and a
 * trailing newline. The `unchanged` comparison and the test that pins the
 * committed snapshot to this format rely on it being the only writer.
 */
function formatSnapshot(data) {
  const days = data.days.map((day) => `    ${JSON.stringify(day)}`).join(',\n');
  return `{\n  "source": ${JSON.stringify(data.source)},\n  "fetched": ${JSON.stringify(
    data.fetched
  )},\n  "days": [\n${days}\n  ]\n}\n`;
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

  const json = formatSnapshot(data);
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  if (current === json) {
    console.log(
      `Unchanged ${OUTPUT}: ${data.days.length} days ` +
        `(${data.days[0][0]} → ${data.days.at(-1)[0]}), fetched ${data.fetched}.`
    );
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, json, 'utf8');
  console.log(
    `Wrote ${OUTPUT}: ${data.days.length} days ` +
      `(${data.days[0][0]} → ${data.days.at(-1)[0]}), fetched ${data.fetched}.`
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Could not refresh ${OUTPUT}: ${error.message}`);
    console.error(
      'Save https://github.com/users/ziangdotz/contributions as HTML and run ' +
        '`node scripts/contributions.cjs --file <path>` instead.'
    );
    process.exit(1);
  });
}

module.exports = { USER, SOURCE, OUTPUT, formatSnapshot, parse };
