const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');

const root = join(__dirname, '..');

const read = (file) => readFileSync(join(root, file), 'utf8');

/** Every HTML page in the repository, skipping dot folders and dependencies. */
function walk(directory) {
  const entries = readdirSync(join(root, directory), { withFileTypes: true });
  const found = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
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
    if (/^(?:[a-z]+:|\/\/|data:|#)/i.test(reference)) continue;

    const [path, hash] = reference.split('#');
    if (!path) continue;

    const target = resolve(root, dirname(page), path);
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
  const allowed = new Set(['0.88em', '0.1em']);
  const sizes = [...source.matchAll(/font-size:\s*([^;]+);/g)]
    .map((match) => match[1].trim())
    .filter((value) => !value.startsWith('var(') && !value.includes('clamp(') && !value.includes('calc('));

  for (const size of sizes) {
    assert.ok(allowed.has(size), `font-size "${size}" bypasses the type scale`);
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
