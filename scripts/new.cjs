#!/usr/bin/env node
/**
 * Create a new item under `pages/` from a template, then sync.
 *
 *   node scripts/new.cjs --title "文章标题" \
 *     --summary "摘要" --category "设计取舍" --tags "设计系统, 色彩" \
 *     --minutes 7 --kicker "Design / tokens" [--date 2026-12-02] [--cover 16:9]
 *
 *   node scripts/new.cjs --title "探索标题" --explore \
 *     --summary "摘要" --kicker "Explore / topic" [--tag 主题]
 *
 * The directory is named after the title, so the title is required and must be
 * usable as a directory name. Only `--title` is required; everything else has a
 * sensible default so a draft can be started with one flag.
 *
 * The starter file comes from `templates/article.md` or `templates/explore.html`:
 * its front matter values are replaced with the flags, and its body is kept as
 * the starting point. Keeping the template in one place means the sample syntax
 * and the file layout documented there cannot drift from what `new` writes.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { root, COLLECTIONS, PAGES_DIR } = require('./lib/articles.cjs');
const { escapeHtml } = require('./lib/html.cjs');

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

const title = typeof args.title === 'string' ? args.title.trim() : '';
if (!title) {
  console.error('Usage: node scripts/new.cjs --title "<标题>" [--explore] [options]');
  console.error('Options: --summary --category --tags --minutes --kicker --date --cover --tag');
  process.exit(1);
}

/* The directory name is the title, so it has to survive a filesystem. */
const illegal = /[<>:"/\\|?*\u0000-\u001f]/;
if (illegal.test(title) || /[. ]$/.test(title)) {
  console.error(`标题 "${title}" 不能直接做目录名：不能含 < > : " / \\ | ? *，也不能以点或空格结尾。`);
  process.exit(1);
}

const today = new Date();
const iso = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
const date = typeof args.date === 'string' ? args.date : iso(today);
const isExplore = Boolean(args.explore);

const collection = isExplore ? COLLECTIONS.explore : COLLECTIONS.notes;
const directory = path.join(root, PAGES_DIR, collection, title);

if (fs.existsSync(directory)) {
  console.error(`拒绝覆盖已存在的目录：${path.relative(root, directory)}`);
  process.exit(1);
}

fs.mkdirSync(path.join(directory, 'img'), { recursive: true });

const templateFile = isExplore ? 'templates/explore.html' : 'templates/article.md';
const template = fs.readFileSync(path.join(root, templateFile), 'utf8');
const match = template.match(/^---\n([\s\S]*?)\n---\n?/);
if (!match) throw new Error(`${templateFile}: missing front matter (--- ... ---)`);

const fields = isExplore
  ? {
      title,
      summary: typeof args.summary === 'string' ? args.summary : '一句话摘要，写完后请替换。',
      date,
      updated: date,
      kicker: typeof args.kicker === 'string' ? args.kicker : 'Explore / draft',
      tag: typeof args.tag === 'string' ? args.tag : '实验',
    }
  : {
      title,
      summary: typeof args.summary === 'string' ? args.summary : '一句话摘要，写完后请替换。',
      date,
      updated: date,
      category: typeof args.category === 'string' ? args.category : '笔记',
      tags: typeof args.tags === 'string' ? args.tags : '笔记',
      minutes: typeof args.minutes === 'string' ? args.minutes : '5',
      kicker: typeof args.kicker === 'string' ? args.kicker : 'Notes / draft',
      cover: typeof args.cover === 'string' ? args.cover : '16:9',
    };

/* Rewrite only the keys we own; comments and any extra lines stay as written. */
const frontLines = match[1].split('\n').map((line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return line;
  const separator = trimmed.indexOf(':');
  if (separator === -1) return line;
  const key = trimmed.slice(0, separator).trim();
  return Object.prototype.hasOwnProperty.call(fields, key) ? `${key}: ${fields[key]}` : line;
});
/* Replace body tokens such as {{title}} in the template with the values the
   scaffold just chose, so an explore page can own its own <h1> and copy
   without a second manual pass. Escaped values stay safe in HTML. */
const fieldTokens = Object.fromEntries(
  Object.entries(fields).map(([key, value]) => [key, escapeHtml(String(value || ''))])
);
fieldTokens.dateText = escapeHtml(String(fields.date || '').replaceAll('-', '.'));
fieldTokens.updatedText = escapeHtml(
  String(fields.updated || fields.date || '').replaceAll('-', '.')
);
const body = template
  .slice(match[0].length)
  .replace(/\{\{(\w+)\}\}/g, (token, key) =>
    Object.prototype.hasOwnProperty.call(fieldTokens, key) ? fieldTokens[key] : token
  );
const output = `---\n${frontLines.join('\n')}\n---\n${body}`;

if (isExplore) {
  fs.mkdirSync(path.join(directory, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(directory, 'page.html'), output, 'utf8');
  console.log(`Created ${path.relative(root, path.join(directory, 'page.html'))}`);
} else {
  fs.writeFileSync(path.join(directory, '正文.md'), output, 'utf8');
  console.log(`Created ${path.relative(root, path.join(directory, '正文.md'))}`);
}

execFileSync(process.execPath, [path.join(__dirname, 'sync.cjs')], { stdio: 'inherit' });
