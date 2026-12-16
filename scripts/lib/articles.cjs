/**
 * Shared article discovery and metadata parsing for the content scripts.
 *
 * Every article is a standalone HTML file in `writing/` with a front-matter
 * comment at the top:
 *
 *   <!-- article-meta
 *   title: ...
 *   summary: ...
 *   date: 2026-12-02
 *   updated: 2026-12-07
 *   category: ...
 *   tags: a, b
 *   minutes: 7
 *   kicker: ...
 *   -->
 *
 * `scripts/sync.cjs` reads that block and rewrites every derived surface:
 * index cards, sitemap, feed, head metadata, JSON-LD, article header, TOC
 * and heading ids.
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const SITE = 'https://ziangdotz.github.io';
const SITE_NAME = 'ziangdotz';
const OG_IMAGE = `${SITE}/assets/img/og-image.png`;
const OG_IMAGE_ALT = 'ziangdotz 个人主页预览图';

/**
 * Last meaningful change to the homepage itself. Bump this when editing
 * index.html outside the generated `.post-list`; article dates come from
 * their own `article-meta` blocks, so sitemap/feed dates never drift.
 */
const SITE_UPDATED = '2026-12-16';

const ARTICLES_DIR = 'writing';
const EXPLORE_DIR = 'explore';

function read(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8');
}

function write(relative, content) {
  fs.writeFileSync(path.join(root, relative), content, 'utf8');
}

function parseFrontMatter(source, file) {
  const match = source.match(/<!-- article-meta\n([\s\S]*?)-->/);
  if (!match) throw new Error(`${file}: missing <!-- article-meta ... --> block`);

  const fields = {};
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf(':');
    if (separator === -1) throw new Error(`${file}: malformed metadata line "${trimmed}"`);
    fields[trimmed.slice(0, separator).trim()] = trimmed.slice(separator + 1).trim();
  }

  for (const key of ['title', 'summary', 'date', 'category', 'minutes', 'kicker']) {
    if (!fields[key]) throw new Error(`${file}: metadata is missing "${key}"`);
  }
  const updated = fields.updated || fields.date;
  for (const [key, value] of [['date', fields.date], ['updated', updated]]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error(`${file}: "${key}" must be YYYY-MM-DD (got "${value}")`);
    }
  }
  if (!/^\d+$/.test(fields.minutes)) {
    throw new Error(`${file}: "minutes" must be a whole number (got "${fields.minutes}")`);
  }
  if (fields.summary.length > 160) {
    throw new Error(
      `${file}: "summary" is ${fields.summary.length} chars; meta descriptions must be <= 160`
    );
  }

  const tags = (fields.tags || '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return {
    file,
    slug: path.basename(file, '.html'),
    url: `${SITE}/${file}`,
    path: `/${file}`,
    title: fields.title,
    summary: fields.summary,
    date: fields.date,
    updated,
    category: fields.category,
    tags,
    minutes: fields.minutes,
    kicker: fields.kicker,
  };
}

function listArticles() {
  const directory = path.join(root, ARTICLES_DIR);
  const files = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith('.html'))
    .sort()
    .map((name) => `${ARTICLES_DIR}/${name}`);

  return files
    .map((file) => parseFrontMatter(read(file), file))
    .sort((a, b) => (a.date === b.date ? a.file.localeCompare(b.file) : b.date.localeCompare(a.date)));
}

/**
 * Parse an explore page's `<!-- explore-meta ... -->` block.
 *
 * Explore pages are lighter than articles: title, summary, date, updated,
 * kicker and an optional tag. They appear as items in the homepage explore
 * list and each has its own preview card.
 */
function parseExplore(source, file) {
  const match = source.match(/<!-- explore-meta\n([\s\S]*?)-->/);
  if (!match) throw new Error(`${file}: missing <!-- explore-meta ... --> block`);

  const fields = {};
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf(':');
    if (separator === -1) throw new Error(`${file}: malformed metadata line "${trimmed}"`);
    fields[trimmed.slice(0, separator).trim()] = trimmed.slice(separator + 1).trim();
  }

  for (const key of ['title', 'summary', 'date', 'kicker']) {
    if (!fields[key]) throw new Error(`${file}: metadata is missing "${key}"`);
  }
  const updated = fields.updated || fields.date;
  for (const [key, value] of [['date', fields.date], ['updated', updated]]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error(`${file}: "${key}" must be YYYY-MM-DD (got "${value}")`);
    }
  }
  if (fields.summary.length > 160) {
    throw new Error(
      `${file}: "summary" is ${fields.summary.length} chars; meta descriptions must be <= 160`
    );
  }

  return {
    file,
    slug: path.basename(file, '.html'),
    url: `${SITE}/${file}`,
    path: `/${file}`,
    title: fields.title,
    summary: fields.summary,
    date: fields.date,
    updated,
    kicker: fields.kicker,
    tag: fields.tag || '',
  };
}

function listExplore() {
  const directory = path.join(root, EXPLORE_DIR);
  const files = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith('.html'))
    .sort()
    .map((name) => `${EXPLORE_DIR}/${name}`);

  return files
    .map((file) => parseExplore(read(file), file))
    .sort((a, b) => (a.date === b.date ? a.file.localeCompare(b.file) : b.date.localeCompare(a.date)));
}

/** `2026-12-02` -> `2026.12.02` */
function dottedDate(iso) {
  return iso.replaceAll('-', '.');
}

/** `2026-12-02` -> `2026.12` */
function monthLabel(iso) {
  return iso.slice(0, 7).replace('-', '.');
}

/** `2026-12-02` -> `2026 年 12 月` */
function chineseMonth(iso) {
  const [year, month] = iso.split('-');
  return `${year} 年 ${Number(month)} 月`;
}

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** Plain text of an inline HTML fragment, used for heading ids and the TOC. */
function headingText(html) {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/** Stable heading id derived from the heading text (FNV-1a, 32-bit). */
function headingId(text) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(headingText(text), 'utf8')) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `h-${hash.toString(16).padStart(8, '0')}`;
}

/** Replace the block between `start` and `end` markers, preserving indentation. */
function replaceRegion(source, name, content, file) {
  const start = `<!-- sync:${name}:start -->`;
  const end = `<!-- sync:${name}:end -->`;
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    throw new Error(`${file}: missing sync:${name} markers`);
  }
  const indent = source.slice(0, startIndex).match(/(?:^|\n)([ \t]*)$/)?.[1] || '';
  const block = content ? `\n${content(indent)}\n${indent}` : `\n${indent}`;
  return source.slice(0, startIndex + start.length) + block + source.slice(endIndex);
}

module.exports = {
  root,
  SITE,
  SITE_NAME,
  OG_IMAGE,
  OG_IMAGE_ALT,
  SITE_UPDATED,
  read,
  write,
  listArticles,
  listExplore,
  dottedDate,
  monthLabel,
  chineseMonth,
  escapeXml,
  escapeHtml,
  headingText,
  headingId,
  replaceRegion,
};
