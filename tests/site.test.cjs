const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');

const root = join(__dirname, '..');

const read = (file) => readFileSync(join(root, file), 'utf8');

/** Every HTML page in the repository, skipping dot folders and dependencies. */
function walk(directory) {
  const entries = readdirSync(join(root, directory), { withFileTypes: true });
  const found = [];

  for (const entry of entries) {
    if (
      entry.name.startsWith('.') ||
      entry.name === 'node_modules' ||
      entry.name === 'templates'
    ) {
      continue;
    }
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...walk(path));
    else if (entry.name.endsWith('.html')) found.push(path);
  }
  return found.sort();
}

/* Discovered, not listed: a new article is covered the moment it exists. */
const pages = walk('');
const indexable = pages.filter((page) => page !== '404.html');

/** Collect every local reference from a page and assert the target exists. */
function checkLocalReferences(page) {
  const source = read(page);
  const references = [...source.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);

  for (const reference of references) {
    if (/^(?:[a-z]+:|\/\/|data:)/i.test(reference)) continue;

    const [path, hash] = reference.split('#');

    /* Same-page anchor: `#id` or a path-less reference on the current file. */
    if (!path) {
      if (hash) {
        assert.ok(
          new RegExp(`\\bid="${hash}"`).test(source),
          `${page}: missing same-page anchor #${hash}`
        );
      }
      continue;
    }

    /* Root-absolute references (used by 404.html) resolve from the site root. */
    const target = path.startsWith('/')
      ? resolve(root, `.${path}`)
      : resolve(root, dirname(page), path);
    assert.ok(existsSync(target), `${page}: missing local file ${reference}`);

    if (hash && target.endsWith('.html')) {
      const targetSource = readFileSync(target, 'utf8');
      assert.ok(
        new RegExp(`\\bid="${hash}"`).test(targetSource),
        `${page}: missing anchor ${reference}`
      );
    }
  }
}

test('404.html only uses root-absolute asset and page paths', () => {
  const source = read('404.html');
  const references = [...source.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);

  for (const reference of references) {
    if (/^(?:https?:|\/|#)/i.test(reference)) continue;
    assert.fail(`404.html: relative reference "${reference}" breaks on nested unknown URLs`);
  }
});

for (const page of pages) {
  test(`${page}: local links and assets resolve`, () => {
    checkLocalReferences(page);
  });

  test(`${page}: has one h1 and the expected head metadata`, () => {
    const source = read(page);
    assert.match(source, /^<!doctype html>/i);
    assert.match(source, /<html lang="zh-CN">/);
    assert.equal((source.match(/<h1\b/g) || []).length, 1);

    const ids = [...source.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'IDs must be unique');

    assert.match(source, /<title>[^<]+<\/title>/);
    assert.match(source, /<meta\s+name="description"\s+content="[^"]+"/);
    assert.match(source, /<meta\s+name="viewport"\s+content="[^"]+"/);

    const description = source.match(/<meta\s+name="description"\s+content="([^"]+)"/)[1];
    assert.ok(description.length <= 160, `${page}: description is ${description.length} chars`);

    const title = source.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(title.length <= 70, `${page}: title is ${title.length} chars`);
  });

  test(`${page}: every sprite reference has a symbol`, () => {
    const source = read(page);
    const symbols = new Set(
      [...source.matchAll(/<symbol id="([^"]+)"/g)].map((match) => match[1])
    );
    const uses = [...source.matchAll(/<use href="#([^"]+)"/g)].map((match) => match[1]);

    for (const id of uses) {
      assert.ok(symbols.has(id), `${page}: <use href="#${id}"> has no matching <symbol>`);
    }
    for (const id of symbols) {
      assert.ok(uses.includes(id), `${page}: <symbol id="${id}"> is never used`);
    }
  });

  test(`${page}: nav targets match the sections on the page`, () => {
    const source = read(page);
    const sections = [...source.matchAll(/data-section="([^"]+)"/g)].map((match) => match[1]);
    if (!sections.length) return;

    for (const section of sections) {
      assert.ok(
        new RegExp(`\\bid="${section}"`).test(source),
        `${page}: nav tab "${section}" has no matching section id`
      );
    }

    const nav = [...source.matchAll(/<nav class="site-nav[\s\S]*?<\/nav>/g)][0][0];
    const labels = [...nav.matchAll(/data-section="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(
      labels,
      ['overview', 'writing', 'projects', 'explore'],
      `${page}: nav tabs must follow the homepage section order`
    );

    assert.equal(
      (source.match(/aria-current="location"/g) || []).length,
      1,
      `${page}: exactly one nav tab should be current`
    );
  });
}

/* ---------------------------------------------------------------------------
   Shared layout
   --------------------------------------------------------------------------- */

/** Pull one chrome region out of a page. */
function chrome(source, tag, className) {
  const match = source.match(new RegExp(`<${tag} class="${className}">[\\s\\S]*?</${tag}>`));
  assert.ok(match, `missing <${tag} class="${className}">`);
  return match[0];
}

/**
 * Compare structure and copy, not destinations: hrefs legitimately differ by
 * directory depth and by which tab is current, and both are already covered
 * by the link and navigation tests above.
 */
function normalizeChrome(block) {
  return block
    .replace(/\s(?:href|data-section|aria-current)="[^"]*"/g, '')
    .replace(/\sclass="([^"]*)"/g, (_, value) => {
      const classes = value.replace(/\bis-active\b/g, '').trim();
      return classes ? ` class="${classes}"` : '';
    })
    .replace(/\s+/g, ' ')
    .replace(/\s+>/g, '>')
    .replace(/<\s+/g, '<')
    .trim();
}

test('every page shares one header and footer', () => {
  const reference = read('index.html');

  for (const [tag, className] of [
    ['header', 'site-header'],
    ['footer', 'ui-container site-footer'],
  ]) {
    const expected = normalizeChrome(chrome(reference, tag, className));

    for (const page of pages) {
      assert.equal(
        normalizeChrome(chrome(read(page), tag, className)),
        expected,
        `${page}: <${tag}> drifted from the shared layout`
      );
    }
  }
});

test('homepage orders writing, projects and explore consistently', () => {
  const source = read('index.html');

  const sections = [...source.matchAll(/<section class="content-section" id="([^"]+)"/g)].map(
    (match) => match[1]
  );
  assert.deepEqual(sections, ['writing', 'projects', 'explore'], 'section order drifted');

  const indexes = [...source.matchAll(/<span class="section-index">(\d+)<\/span>/g)].map(
    (match) => match[1]
  );
  assert.deepEqual(indexes, ['01', '02', '03'], 'section indexes must follow the visual order');

  const nav = [...source.matchAll(/data-section="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(
    nav,
    ['overview', ...sections],
    'nav tabs must follow the same order as the sections'
  );

  const actions = [...source.matchAll(/<div class="hero-actions">([\s\S]*?)<\/div>/g)][0][1];
  const buttons = [...actions.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a\s*>/g)].map((match) =>
    match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  );
  assert.deepEqual(
    buttons,
    ['访问 GitHub （新窗口打开）', '阅读文章', '浏览项目'],
    'hero action order drifted'
  );
  assert.match(
    actions,
    /class="ui-button ui-button--primary"[\s\S]*?https:\/\/github\.com\/ziangdotz/
  );
});

test('homepage explore section lists items and previews that match', () => {
  const source = read('index.html');
  const aside = source.match(/<aside class="ui-card hero-aside"[\s\S]*?<\/aside>/)[0];
  assert.match(aside, /href="#explore"/, 'hero aside should link to the explore section');
  assert.doesNotMatch(aside, /ui-definitions/, 'hero aside should not repeat project specs');

  const list = source.match(/<div\s+class="explore-list"[\s\S]*?<\/div>/)[0];
  const tabs = [...list.matchAll(/data-explore-target="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(
    tabs,
    ['explore-pelican-bicycle', 'explore-useless-blank-page'],
    'explore section should start with the two example pages'
  );

  const panels = [
    ...source.matchAll(/<article\s+class="ui-card explore-panel"[\s\S]*?<\/article>/g),
  ].map((match) => match[0]);
  assert.equal(panels.length, tabs.length, 'each explore item needs one preview panel');

  for (const [index, tab] of tabs.entries()) {
    assert.ok(list.includes(`id="${tab}-tab"`), `explore tab ${tab} missing an id`);
    assert.ok(
      panels[index].includes(`data-explore-panel="${tab}"`),
      `explore preview ${tab} is missing or out of order`
    );
    assert.ok(
      panels[index].includes(`id="${tab}-panel"`) && panels[index].includes(`aria-labelledby="${tab}-tab"`),
      `explore preview ${tab} must be linked to its tab`
    );
    assert.match(
      panels[index],
      /href="explore\/[a-z0-9-]+\.html"/,
      `explore preview ${tab} needs a link into the full page`
    );
  }

  assert.equal(
    (list.match(/aria-selected="true"/g) || []).length,
    1,
    'exactly one explore item should start selected'
  );
  assert.equal(
    (source.match(/role="tabpanel"/g) || []).length,
    tabs.length,
    'every explore item needs a tabpanel'
  );
});

test('every page applies a stored theme before first paint', () => {
  const snippets = new Set();

  for (const page of pages) {
    const source = read(page);
    const match = source.match(/<script data-theme-bootstrap>([\s\S]*?)<\/script>/);
    assert.ok(match, `${page}: missing the inline theme bootstrap`);
    snippets.add(match[1].replace(/\s+/g, ' ').trim());

    assert.ok(
      source.indexOf('data-theme-bootstrap') < source.indexOf('rel="stylesheet"'),
      `${page}: the theme bootstrap must run before the stylesheet`
    );
    assert.match(
      source,
      /<script src="[^"]*assets\/js\/site\.js" defer><\/script>/,
      `${page}: site.js must be deferred so it never blocks parsing`
    );
  }

  assert.equal(snippets.size, 1, 'the inline theme bootstrap differs between pages');
});

test('every indexable page carries the full share metadata', () => {
  const required = [
    ['property', 'og:type'],
    ['property', 'og:site_name'],
    ['property', 'og:locale'],
    ['property', 'og:title'],
    ['property', 'og:description'],
    ['property', 'og:url'],
    ['property', 'og:image'],
    ['property', 'og:image:width'],
    ['property', 'og:image:height'],
    ['property', 'og:image:alt'],
    ['name', 'twitter:card'],
    ['name', 'twitter:title'],
    ['name', 'twitter:description'],
    ['name', 'twitter:image'],
  ];

  for (const page of indexable) {
    const source = read(page);

    for (const [attribute, value] of required) {
      assert.match(
        source,
        new RegExp(`<meta\\s+${attribute}="${value}"\\s+content="[^"]+"`),
        `${page}: missing ${value}`
      );
    }

    assert.match(source, /<link rel="canonical" href="https:\/\//, `${page}: missing canonical`);
  }
});

test('stylesheets reference only existing files', () => {
  const files = ['assets/css/style.css'];
  const pattern = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;

  for (const file of files) {
    const source = read(file);
    for (const match of source.matchAll(pattern)) {
      const reference = match[1].trim();
      if (/^(?:[a-z]+:|\/\/|data:|#)/i.test(reference)) continue;

      const target = resolve(root, dirname(file), reference);
      assert.ok(existsSync(target), `${file}: missing asset ${reference}`);
    }
  }
});

test('scripts avoid unbounded console output and use strict mode', () => {
  const source = read('assets/js/site.js');
  assert.doesNotMatch(source, /console\.(?:log|warn|error)\(/, 'no console output in production');
  assert.match(source, /^\/\*[\s\S]*?\*\/\s*\(\(\) => \{/, 'script is an IIFE');
});

test('sitemap lists real, indexable pages only', () => {
  const sitemap = read('sitemap.xml');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.ok(locations.length >= 1);

  for (const location of locations) {
    const url = new URL(location);
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    assert.notEqual(file, '404.html', '404 must not be indexed');
    assert.ok(existsSync(join(root, file)), `sitemap entry does not exist: ${file}`);

    const source = read(file);
    assert.match(source, /<meta name="robots" content="index/, `${file} must be indexable`);
  }

  const urls = locations.map((location) => new URL(location).pathname);
  assert.equal(new Set(urls).size, urls.length, 'sitemap has duplicate URLs');
});

test('every page with content is listed in the sitemap', () => {
  const sitemap = read('sitemap.xml');
  const listed = new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
      new URL(match[1]).pathname === '/' ? 'index.html' : new URL(match[1]).pathname.slice(1)
    )
  );

  for (const page of indexable) {
    assert.ok(listed.has(page), `${page} is missing from sitemap.xml`);
  }
});

test('share metadata points at real images', () => {
  for (const page of pages) {
    const source = read(page);
    if (page === '404.html') continue;

    const image = source.match(/<meta property="og:image" content="([^"]+)"/);
    assert.ok(image, `${page}: missing og:image`);

    const url = new URL(image[1]);
    const file = url.pathname.slice(1);
    assert.ok(existsSync(join(root, file)), `${page}: og:image does not exist (${file})`);

    assert.match(source, /<meta name="twitter:card" content="summary_large_image"/);
    assert.match(source, /<meta property="og:image:width" content="1200"/);
  }
});

test('web manifest is valid and its icons exist', () => {
  const manifest = JSON.parse(read('site.webmanifest'));
  assert.ok(manifest.name);
  assert.ok(manifest.start_url);
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  assert.ok(
    manifest.icons.some((icon) => icon.purpose === 'maskable'),
    'manifest needs a maskable icon'
  );

  for (const icon of manifest.icons) {
    const file = icon.src.replace(/^\//, '');
    assert.ok(existsSync(join(root, file)), `manifest icon does not exist: ${file}`);
  }
});

test('head metadata links a manifest and structured data', () => {
  for (const page of pages) {
    const source = read(page);
    assert.match(source, /<link rel="manifest" href="[^"]*site\.webmanifest"/, page);
    assert.match(source, /<link rel="apple-touch-icon" href="[^"]*apple-touch-icon\.png"/, page);

    if (page === '404.html') continue;
    assert.match(source, /application\/ld\+json/, `${page}: missing structured data`);

    const json = source.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
    )[1];
    const data = JSON.parse(json);
    assert.ok(data['@type'] === 'Person' || data['@type'] === 'BlogPosting', page);
  }
});

test('pages do not hardcode font sizes outside the token scale', () => {
  const source = read('assets/css/style.css');
  const allowed = new Set(['0.88em']);
  const sizes = [...source.matchAll(/font-size:\s*([^;]+);/g)]
    .map((match) => match[1].trim())
    .filter((value) => !value.startsWith('var(') && !value.includes('clamp(') && !value.includes('calc('));

  for (const size of sizes) {
    assert.ok(allowed.has(size), `font-size "${size}" bypasses the type scale`);
  }
});

test('line-heights also come from the token scale', () => {
  const source = read('assets/css/style.css');
  const allowed = new Set(['inherit', 'normal']);
  const heights = [...source.matchAll(/line-height:\s*([^;]+);/g)]
    .map((match) => match[1].trim())
    .filter((value) => !value.startsWith('var('));

  for (const height of heights) {
    assert.ok(allowed.has(height), `line-height "${height}" bypasses the line-height scale`);
  }
});

test('the palette is defined once and resolved by light-dark()', () => {
  const source = read('assets/css/style.css');
  assert.match(source, /color-scheme: light dark;/, 'the root must follow the system by default');
  assert.match(source, /--bg: light-dark\(/, 'colors must resolve through light-dark()');
  assert.doesNotMatch(
    source,
    /prefers-color-scheme: dark/,
    'a second dark palette would drift; keep it in light-dark()'
  );
});

test('the custom font stays inside its budget', () => {
  const bytes = statSync(join(root, 'assets/fonts/InterVariable.woff2')).size;
  assert.ok(bytes <= 80 * 1024, `font is ${Math.round(bytes / 1024)} KB, over the 80 KB budget`);
  assert.match(read('assets/css/style.css'), /unicode-range:/, 'the font must declare a subset range');
});

test('the font subset covers every Latin character the pages use', () => {
  const declaration = read('assets/css/style.css').match(/unicode-range:([^;]+);/);
  assert.ok(declaration, '@font-face must declare unicode-range');

  const ranges = [...declaration[1].matchAll(/U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?/g)].map(
    ([, from, to]) => [parseInt(from, 16), parseInt(to ?? from, 16)]
  );
  const covered = (code) => ranges.some(([from, to]) => code >= from && code <= to);

  /* Only the blocks the subset claims to own: CJK and emoji still fall back. */
  const typographic = (code) =>
    code <= 0x00ff ||
    (code >= 0x2000 && code <= 0x206f) ||
    (code >= 0x2100 && code <= 0x214f) ||
    (code >= 0x2190 && code <= 0x21ff) ||
    (code >= 0x2200 && code <= 0x22ff);

  for (const page of pages) {
    for (const char of new Set(read(page))) {
      const code = char.codePointAt(0);
      if (!typographic(code)) continue;
      assert.ok(covered(code), `${page}: U+${code.toString(16).toUpperCase()} falls outside the subset`);
    }
  }
});

test('responsive rules keep touch targets large enough', () => {
  const source = read('assets/css/style.css');
  assert.match(source, /@media \(pointer: coarse\)/);
  assert.match(source, /\.ui-text-link,[\s\S]*?min-height: 44px;/);
});

test('cascade layers are declared in order and every rule lives in one', () => {
  const source = read('assets/css/style.css');
  const declaration = source.match(/^@layer\s+([^;]+);/m);
  assert.ok(declaration, 'stylesheets must declare the layer order up front');
  const names = declaration[1].split(',').map((name) => name.trim());
  assert.deepEqual(names, ['tokens', 'base', 'components', 'pages', 'utilities', 'overrides']);

  for (const name of names) {
    assert.match(source, new RegExp(`^@layer ${name} \\{`, 'm'), `missing @layer ${name}`);
  }
  const opened = (source.match(/^@layer [a-z]+ \{/gm) || []).length;
  assert.equal(opened, names.length, 'every @layer block should be declared once');
});

test('component layer never hardcodes colors', () => {
  const source = read('assets/css/style.css');
  const start = source.indexOf('@layer components {');
  const end = source.indexOf('@layer pages {');
  assert.ok(start !== -1 && end > start, 'could not locate the components layer');
  const block = source.slice(start, end);

  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/, 'components must use palette tokens');
  assert.doesNotMatch(block, /\brgba?\(/, 'components must use palette tokens');
});

test('color tokens meet the documented contrast contract', () => {
  const source = read('assets/css/style.css');
  const tokens = {};
  for (const match of source.matchAll(/--([a-z0-9-]+):\s*light-dark\(([^)]+)\);/g)) {
    const [light, dark] = match[2].split(',').map((value) => value.trim());
    if (/^#[0-9a-f]{6}$/i.test(light) && /^#[0-9a-f]{6}$/i.test(dark)) {
      tokens[match[1]] = { light, dark };
    }
  }

  const luminance = (hex) => {
    const channels = hex
      .slice(1)
      .match(/../g)
      .map((value) => parseInt(value, 16) / 255)
      .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const ratio = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };

  for (const theme of ['light', 'dark']) {
    const at = (name) => {
      assert.ok(tokens[name], `missing color token --${name}`);
      return tokens[name][theme];
    };

    for (const foreground of ['ink', 'ink-2', 'ink-3']) {
      for (const background of ['bg', 'surface', 'surface-2']) {
        const value = ratio(at(foreground), at(background));
        assert.ok(
          value >= 4.5,
          `${theme}: --${foreground} on --${background} is ${value.toFixed(2)}:1, below 4.5:1`
        );
      }
    }

    assert.ok(ratio(at('ink'), at('bg')) >= 7, `${theme}: primary text must reach 7:1`);
    assert.ok(ratio(at('accent'), at('bg')) >= 4.5, `${theme}: accent must reach 4.5:1`);
    assert.ok(
      ratio(at('accent-hover'), at('accent-soft')) >= 4.5,
      `${theme}: accent-hover on accent-soft must reach 4.5:1`
    );

    const border = ratio(at('border'), at('bg'));
    assert.ok(
      border >= 1.3 && border <= 1.6,
      `${theme}: --border on --bg is ${border.toFixed(2)}:1, outside 1.3–1.6:1`
    );
  }
});

test('generated content matches the article metadata', () => {
  const output = execFileSync(process.execPath, [join(root, 'scripts/sync.cjs'), '--check'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.match(output, /In sync:/);
});

test('article front matter and feed agree', () => {
  const { listArticles } = require(join(root, 'scripts/lib/articles.cjs'));
  const articles = listArticles();
  assert.ok(articles.length >= 1);

  const feed = read('feed.xml');
  for (const article of articles) {
    assert.match(feed, new RegExp(`<id>${article.url.replace(/[.]/g, '\\.')}</id>`));
    assert.match(feed, new RegExp(`<link href="${article.url.replace(/[.]/g, '\\.')}"`));
    const source = read(article.file);
    assert.match(source, /<!-- sync:meta:start -->/, `${article.file}: missing meta region`);
  }
});

test('sitemap lastmod follows article and explore metadata', () => {
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  const articles = new Map(
    [...listArticles(), ...listExplore()].map((article) => [article.file, article])
  );
  const sitemap = read('sitemap.xml');
  const entries = [
    ...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g),
  ];
  assert.ok(entries.length >= 1, 'sitemap entries must declare lastmod');

  for (const [, location, lastmod] of entries) {
    assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, `${location}: malformed lastmod ${lastmod}`);
    const url = new URL(location);
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (file === 'index.html') continue;
    const article = articles.get(file);
    assert.ok(article, `${location}: sitemap entry has no article metadata`);
    assert.equal(lastmod, article.updated, `${location}: lastmod drifted from metadata`);
  }
});

test('article template shares the layout and theme bootstrap', () => {
  const template = read('templates/article.html');
  const reference = read('index.html');
  const boot = (source) => {
    const match = source.match(/<script data-theme-bootstrap>([\s\S]*?)<\/script>/);
    assert.ok(match, 'missing inline theme bootstrap');
    return match[1].replace(/\s+/g, ' ').trim();
  };

  assert.equal(boot(template), boot(reference), 'template theme bootstrap drifted');
  for (const [tag, className] of [
    ['header', 'site-header'],
    ['footer', 'ui-container site-footer'],
  ]) {
    assert.equal(
      normalizeChrome(chrome(template, tag, className)),
      normalizeChrome(chrome(reference, tag, className)),
      `templates/article.html: <${tag}> drifted from the shared layout`
    );
  }
  for (const region of ['meta', 'jsonld', 'header', 'toc']) {
    assert.match(template, new RegExp(`<!-- sync:${region}:start -->`));
    assert.match(template, new RegExp(`<!-- sync:${region}:end -->`));
  }
});

test('site only talks to its own origins', () => {
  const allowed = new Set([
    'ziangdotz.github.io',
    'github.com',
    'schema.org',
    'www.w3.org',
    'www.sitemaps.org',
  ]);
  const files = [...pages, 'assets/css/style.css', 'assets/js/site.js', 'feed.xml', 'sitemap.xml'];

  for (const file of files) {
    const source = read(file);
    for (const match of source.matchAll(/https?:\/\/([^/\s"'<>)]+)/g)) {
      const host = match[1].toLowerCase();
      assert.ok(
        allowed.has(host),
        `${file}: unexpected external origin ${host} (no third-party runtime requests)`
      );
    }
    /* These files ship to the browser: no third-party <script>, <img> or fetch targets. */
    for (const match of source.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)) {
      const host = new URL(match[1]).host.toLowerCase();
      assert.ok(
        host === 'ziangdotz.github.io' || host === 'github.com',
        `${file}: runtime asset points at a third-party origin (${host})`
      );
    }
  }
});
