#!/usr/bin/env node
/**
 * Create a new article from templates/article.html and sync derived surfaces.
 *
 *   node scripts/new.cjs --slug design-tokens --title "标题" \
 *     --summary "摘要" --category "设计取舍" --tags "设计系统, 色彩" \
 *     --minutes 7 --kicker "Design / tokens" [--date 2026-12-02]
 *
 * Only `--slug` and `--title` are required; everything else has a sensible
 * default so a quick draft can be started with two flags.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { root } = require('./lib/articles.cjs');

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const token = argv[i];
  if (!token.startsWith('--')) continue;
  const key = token.slice(2);
  const next = argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[key] = true;
  else {
    args[key] = next;
    i += 1;
  }
}

const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
const title = typeof args.title === 'string' ? args.title.trim() : '';
if (!slug || !title) {
  console.error('Usage: node scripts/new.cjs --slug <slug> --title "<标题>" [options]');
  console.error('Options: --summary --category --tags --minutes --kicker --date');
  process.exit(1);
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error(`Slug "${slug}" must be lowercase kebab-case (a-z, 0-9, -).`);
  process.exit(1);
}

const today = new Date();
const iso = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
const date = typeof args.date === 'string' ? args.date : iso(today);

const fields = {
  title,
  summary: typeof args.summary === 'string' ? args.summary : '一句话摘要，写完后请替换。',
  date,
  updated: date,
  category: typeof args.category === 'string' ? args.category : '笔记',
  tags: typeof args.tags === 'string' ? args.tags : '笔记',
  minutes: typeof args.minutes === 'string' ? args.minutes : '5',
  kicker: typeof args.kicker === 'string' ? args.kicker : 'Notes / draft',
};

const target = path.join(root, 'writing', `${slug}.html`);
if (fs.existsSync(target)) {
  console.error(`Refusing to overwrite existing article: writing/${slug}.html`);
  process.exit(1);
}

const template = fs.readFileSync(path.join(root, 'templates', 'article.html'), 'utf8');
const metaBlock = [
  '<!-- article-meta',
  ...Object.entries(fields).map(([key, value]) => `${key}: ${value}`),
  '-->',
].join('\n');

const source = template.replace(/<!-- article-meta[\s\S]*?-->/, metaBlock);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, source, 'utf8');

execFileSync(process.execPath, [path.join(__dirname, 'sync.cjs')], { stdio: 'inherit' });
console.log(`Created writing/${slug}.html`);
