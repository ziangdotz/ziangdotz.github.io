#!/usr/bin/env node
/**
 * Build the publishable site into `_site/`.
 *
 *   node scripts/build.cjs
 *
 * Two steps, in order:
 *
 *   1. `scripts/sync.cjs` renders every `pages/**` item to HTML and rewrites
 *      the homepage cards, sitemap and feed. This is the step that turns
 *      `正文.md` into a page.
 *   2. Copy only what a visitor should be able to fetch into `_site/`.
 *
 * The copy is an allowlist, not "everything except": `scripts/`, `tests/`,
 * `docs/`, `templates/` and `.github/` are development material and have no
 * business on the public site. `.git` would be both wrong and enormous.
 *
 * `_site/` is a build artefact and is gitignored. Deployment uploads it as the
 * Pages artifact, so the published tree is exactly the allowlist below.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const out = path.join(root, '_site');

/* Everything a browser may request. Directories are copied recursively. */
const PUBLISH = [
  'index.html',
  '404.html',
  'writing.html',
  'explore.html',
  'projects.html',
  'feed.xml',
  'sitemap.xml',
  'robots.txt',
  'favicon.ico',
  'site.webmanifest',
  '.nojekyll',
  'assets',
  'pages',
];

function main() {
  /* 1. Render. Uses the same generator as `npm run sync`. */
  execFileSync(process.execPath, [path.join(__dirname, 'sync.cjs')], { stdio: 'inherit' });

  /* 2. Stage. Start clean so a removed page cannot linger in the artefact. */
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  let copied = 0;
  for (const entry of PUBLISH) {
    const from = path.join(root, entry);
    if (!fs.existsSync(from)) {
      console.warn(`  skipped ${entry} (missing)`);
      continue;
    }
    const to = path.join(out, entry);
    /* Top-level files are copied as-is; directories go through the filter so
       source files (`正文.md`, `page.html`, other Markdown) stay out of the
       published tree — only the rendered `index.html` is a page. Page assets
       such as `assets/page.css` and `assets/page.js` are meant to be served
       and are published alongside it. */
    if (fs.statSync(from).isDirectory()) {
      fs.cpSync(from, to, { recursive: true, filter: publishable });
    } else {
      fs.copyFileSync(from, to);
    }
    copied += 1;
  }

  /* A build that produced no pages is a failure, not an empty site. */
  const pages = countPages(out);
  if (!pages) {
    console.error('Build produced no HTML pages; refusing to publish an empty site.');
    process.exit(1);
  }

  console.log(`Built _site/ from ${copied} entries (${pages} HTML pages).`);
}

/**
 * What may be published from inside a content directory.
 *
 * A `pages/` item holds both the source and its output: `正文.md` is the
 * article, `index.html` is the page. Only the page belongs on the public site.
 * `page.html` is the source fragment `sync` wraps, and raw Markdown would leak
 * the article before it is rendered. Assets under `assets/` (including
 * `page.css` and `page.js`) are referenced by the rendered page, so they pass
 * through.
 */
function publishable(source) {
  const name = path.basename(source);
  if (name === '正文.md' || name === 'page.html') return false;
  /* Nested helper files a page might keep beside it, but never publish raw. */
  if (name.endsWith('.md')) return false;
  /* Placeholder dotfiles such as `.gitkeep` keep empty `img/` folders in git;
     they are not assets. `.nojekyll` is a top-level file copied as-is. */
  if (name.startsWith('.')) return false;
  return true;
}

function countPages(directory) {
  let total = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countPages(path.join(directory, entry.name));
    else if (entry.name.endsWith('.html')) total += 1;
  }
  return total;
}

main();
