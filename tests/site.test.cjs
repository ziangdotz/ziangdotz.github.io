const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { dirname, join, resolve, relative } = require('node:path');

const root = join(__dirname, '..');
const pages = ['index.html', '404.html', 'writing/no-build-personal-site.html', 'writing/design-tokens.html'];

const read = (file) => readFileSync(join(root, file), 'utf8');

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

  const walk = (directory) => {
    const entries = readdirSync(join(root, directory), { withFileTypes: true });
    const found = [];

    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const path = directory ? `${directory}/${entry.name}` : entry.name;
      if (entry.isDirectory()) found.push(...walk(path));
      else if (entry.name.endsWith('.html') && entry.name !== '404.html') found.push(path);
    }
    return found;
  };

  for (const page of walk('')) {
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

test('responsive rules keep touch targets large enough', () => {
  const source = read('assets/css/style.css');
  assert.match(source, /@media \(pointer: coarse\)/);
  assert.match(source, /\.ui-text-link,[\s\S]*?min-height: 44px;/);
});
