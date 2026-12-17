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
      entry.name === 'templates' ||
      /* Build output: the same pages, staged for deployment. Testing both
         copies would double every page assertion. */
      entry.name === '_site'
    ) {
      continue;
    }
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...walk(path));
    /* `page.html` is a source fragment: `sync` wraps it into `index.html`.
       Only generated pages are real pages, so the fragment is not checked as
       one — it has no doctype, no head, and no shared chrome by design. */
    else if (entry.name.endsWith('.html') && entry.name !== 'page.html') found.push(path);
  }
  return found.sort();
}

/* Discovered, not listed: a new article is covered the moment it exists. */
const pages = walk('');
const indexable = pages.filter((page) => page !== '404.html');

/**
 * Redirect stubs keep the pre-`pages/` URLs alive. They are deliberately not
 * full pages — no chrome, no navigation, no indexable content — so the layout
 * and metadata contracts do not apply to them.
 */
function isRedirectStub(page) {
  return /^(?:writing|explore)\/[^/]+\.html$/.test(page);
}

/** Collect every local reference from a page and assert the target exists. */
function checkLocalReferences(page) {
  const source = read(page);
  const references = [...source.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);

  for (const rawReference of references) {
    /* Attribute values are HTML-escaped, and content paths are percent-encoded
       (the directory name is the title, so it can be Chinese and can contain
       `&` as `%26`). Both have to be undone before the path can be resolved.
       `decodeURI` would leave `%26` alone, so `decodeURIComponent` is the one. */
    const reference = decodeURIComponent(rawReference.replace(/&amp;/g, '&'));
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

    /* Root-absolute references (used by 404.html and generated pages) resolve
       from the site root. A directory URL resolves to its `index.html`. */
    const rootRelative = path.startsWith('/');
    let target = rootRelative
      ? resolve(root, `.${path}`)
      : resolve(root, dirname(page), path);
    if (path.endsWith('/')) target = resolve(target, 'index.html');
    assert.ok(existsSync(target), `${page}: missing local file ${rawReference}`);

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

  if (isRedirectStub(page)) continue;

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
      if (isRedirectStub(page)) continue;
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

  const hero = source.match(/<section class="hero"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(
    hero,
    /hero-actions|ui-button/,
    'the hero is a title panel now; navigation lives in the top tabs'
  );

  /* Exactly one GitHub entry in the hero, or screen readers hear the same link twice. */
  const githubLinks = [...hero.matchAll(/<a\b[^>]*href="https:\/\/github\.com\/ziangdotz"[^>]*>/g)];
  assert.equal(githubLinks.length, 1, 'the hero should expose GitHub exactly once');
  assert.match(githubLinks[0][0], /rel="me noopener noreferrer"/);
  assert.match(githubLinks[0][0], /target="_blank"/);
});

test('every public repository gets a project card', () => {
  const source = read('index.html');
  const snapshot = JSON.parse(read('assets/data/repos.json'));

  const cards = [...source.matchAll(/<article class="project-item[^"]*">[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(cards.length, snapshot.repos.length, 'one card per repository in the snapshot');
  assert.ok(cards.length >= 1, 'the project section must not be empty');

  const snapshotNames = snapshot.repos.map((repo) => repo.name);

  for (const [index, card] of cards.entries()) {
    const repo = snapshot.repos[index];

    /* Order and identity follow the snapshot exactly. */
    assert.match(card, new RegExp(`PROJECT / ${String(index + 1).padStart(3, '0')}`));
    assert.ok(
      card.includes(`href="${repo.url}"`),
      `${repo.name}: the card must link to its repository`
    );
    assert.match(card, /target="_blank"/);
    assert.match(card, /rel="noopener noreferrer"/);
    assert.match(card, /<span class="visually-hidden">（新窗口打开）<\/span>/);
    assert.match(card, /class="project-item__pushed[^"]*"[^>]*>\d{4}\.\d{2}</, `${repo.name}: needs a push date`);
    /* The repository name is one line with a scrollable inner span, so a long
       name never breaks mid-word. */
    assert.match(
      card,
      /class="project-item__title">\s*<span class="project-item__title-text title-text">/,
      `${repo.name}: the name needs an inner span to scroll`
    );
    assert.ok(
      card.includes(`<span class="project-item__title-text title-text">${repo.name}</span>`),
      `${repo.name}: the visible name must match the snapshot`
    );
    /* Every card carries a status badge; archived ones use the plain variant. */
    assert.match(card, /class="ui-badge(?: ui-badge--accent)?"/, `${repo.name}: needs a status badge`);
    if (repo.archived) {
      assert.match(card, /project-item--archived/, `${repo.name}: archived cards need their modifier`);
      assert.match(card, /已归档/, `${repo.name}: archived cards must say so`);
    }
    assert.doesNotMatch(card, /project-item__facts|project-item__label">仓库/, `${repo.name}: no duplicate fact column`);

    /* The sparkline is drawn from the snapshot's weekly buckets, never faked. */
    const weekly = repo.weekly;
    if (Array.isArray(weekly) && weekly.reduce((sum, n) => sum + n, 0) > 0) {
      assert.match(card, /class="project-spark"/, `${repo.name}: needs a commit sparkline`);
      const line = card.match(/class="project-spark__line" d="([^"]+)"/);
      assert.ok(line, `${repo.name}: the sparkline needs a path`);
      /* One point per week: the shape must be the data, not a decoration. */
      assert.equal(
        line[1].split('L').length,
        weekly.length,
        `${repo.name}: the sparkline must plot every week`
      );
      assert.ok(
        card.includes(`class="project-spark__stat mono" lang="en">${weekly.reduce((sum, n) => sum + n, 0)}<`),
        `${repo.name}: the sparkline must state its total`
      );
    } else {
      assert.doesNotMatch(card, /project-spark/, `${repo.name}: no empty sparkline`);
    }
    if (repo.description) {
      assert.ok(card.includes(repo.description.replace(/</g, '&lt;')));
    } else {
      assert.match(card, /class="project-description">[^<]*(项目|仓库)/, `${repo.name}: needs a factual summary`);
      assert.doesNotMatch(card, /这个仓库还没有写描述/, `${repo.name}: no filler copy`);
    }

    if (repo.language) {
      assert.ok(
        card.includes(`<span class="ui-chip">${repo.language}</span>`),
        `${repo.name}: language chip`
      );
    }
  }

  assert.equal(
    (source.match(/sync:projects:start/g) || []).length,
    1,
    'the project list must stay a generated region'
  );

  /* The snapshot must stay clean: no forks; archived ones are allowed but must
     sort after every active repository. */
  assert.match(snapshot.fetched, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(snapshotNames).size, snapshotNames.length, 'duplicate repositories');
  let seenArchived = false;
  for (const repo of snapshot.repos) {
    assert.equal(repo.fork, false, `${repo.name}: forks stay out of the portfolio`);
    if (repo.archived) seenArchived = true;
    else assert.equal(seenArchived, false, `${repo.name}: archived repositories must sort last`);
    assert.match(repo.url, /^https:\/\/github\.com\/ziangdotz\//, `${repo.name}: unexpected host`);
    assert.match(repo.pushed, /^\d{4}-\d{2}-\d{2}$/, `${repo.name}: malformed push date`);
  }

  const css = read('assets/css/style.css');
  /* Two project cards per row; inside a card the copy stacks above the panel. */
  assert.match(
    css,
    /\.project-grid \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
    'the project list must use two columns'
  );
  assert.match(
    css,
    /\.project-item__link \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) clamp\(200px, 42%, 260px\);/,
    'the card must keep copy on the left and the panel on the right'
  );
  assert.match(
    css,
    /\.project-item__panel \{[^}]*display: flex;[^}]*padding: 0;/,
    'the commit panel must sit flush, without its own box'
  );
  assert.doesNotMatch(
    css.match(/\.project-item__panel \{[^}]*\}/)[0],
    /border:|background:/,
    'the commit panel must not draw a border or a fill'
  );
  assert.match(
    css,
    /@media \(max-width: 960px\) \{[\s\S]*?\.project-grid \{[^}]*grid-template-columns: minmax\(0, 1fr\);/,
    'narrow screens must collapse the project grid to one column'
  );
  assert.doesNotMatch(
    css,
    /\.project-item__facts/,
    'a second facts column would duplicate the title and pad the row'
  );
});

test('every post card carries a themed inline cover', () => {
  const source = read('index.html');
  const { listArticles } = require(join(root, 'scripts/lib/articles.cjs'));
  const articles = listArticles();

  const cards = [...source.matchAll(/<article class="post-item">[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(cards.length, articles.length, 'one card per article');

  const motifs = new Set();

  for (const card of cards) {
    /* The cover is inline SVG: no request, no 404, and it follows the theme. */
    assert.doesNotMatch(card, /<img\b/, 'covers must not be image files');
    const cover = card.match(
      /<span class="post-item__cover" data-cover="(16:9|4:3)" aria-hidden="true">([\s\S]*?)<\/span>/
    );
    assert.ok(cover, 'each card needs a cover with a declared ratio');
    assert.match(cover[2], /<svg viewBox="0 0 (120 90|160 90)"/, 'the cover is an inline SVG');
    assert.match(cover[2], /currentColor/, 'the cover must inherit the theme colour');
    assert.doesNotMatch(cover[2], /#[0-9a-fA-F]{3,8}\b/, 'the cover must not hardcode colours');

    /* The ratio and the viewBox must agree, or the motif distorts. */
    const expectedBox = cover[1] === '4:3' ? '120 90' : '160 90';
    assert.match(cover[2], new RegExp(`viewBox="0 0 ${expectedBox}"`), `${cover[1]} needs a matching viewBox`);

    /* Decorative: the link's accessible name stays the title. */
    assert.match(card, /class="post-item__cover" data-cover="[^"]+" aria-hidden="true"/);

    /* Body first, cover second: the cover sits on the right. */
    const bodyAt = card.indexOf('class="post-item__body"');
    const coverAt = card.indexOf('class="post-item__cover"');
    assert.ok(bodyAt !== -1 && coverAt > bodyAt, 'the cover must follow the body');

    motifs.add(cover[2].replace(/\s+/g, ' ').slice(0, 80));
  }

  /* Different articles should not all share one motif. */
  assert.ok(motifs.size >= 2, 'covers should vary between articles');

  const css = read('assets/css/style.css');
  assert.match(
    css,
    /\.post-item__link \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) auto;/,
    'the card must lay the body and the cover side by side'
  );
  assert.match(
    css,
    /\.post-item__cover \{[^}]*color: var\(--ink\);/,
    'the motif must use the primary ink so it clears the contrast floor'
  );
  assert.match(
    css,
    /@media \(max-width: 480px\) \{[\s\S]*?\.post-item__cover[^{]*\{[^}]*order: -1;/,
    'narrow cards must move the cover above the text'
  );
  /* Two ratios only, and each keeps its own shape on narrow screens. */
  assert.match(
    css,
    /\.post-item__cover \{[^}]*aspect-ratio: 16 \/ 9;/,
    'the default cover must reserve a 16:9 box'
  );
  assert.match(
    css,
    /\.post-item__cover\[data-cover='4:3'\] \{[^}]*aspect-ratio: 4 \/ 3;/,
    'the 4:3 cover must reserve its own box'
  );
  /* Height comes from the text column; width follows from the ratio. */
  const coverRule = css.match(/\.post-item__cover \{[^}]*\}/)[0];
  assert.match(coverRule, /height: 100%;/, 'the cover must follow the text column height');
  assert.match(coverRule, /width: auto;/, 'the width must be derived from the ratio');
  assert.match(coverRule, /max-height: 148px;/, 'a tall card must cap the cover height');
});

test('the hero spotlight reveals a decorative English layer', () => {
  const source = read('index.html');
  const hero = source.match(/<section class="hero"[\s\S]*?<\/section>/)[0];

  /* One h1 only: the inverted layer must never be a second heading. */
  assert.equal((hero.match(/<h1\b/g) || []).length, 1, 'the hero must keep a single h1');

  const layerStart = hero.indexOf('<div class="hero-spotlight__layer"');
  assert.ok(layerStart !== -1, 'missing the spotlight layer');
  const layerEnd = hero.indexOf('<aside class="ui-card hero-aside"');
  const layer = hero.slice(layerStart, layerEnd);
  assert.match(layer, /^<div class="hero-spotlight__layer"[^>]*aria-hidden="true"/, 'the English layer is decorative');
  assert.doesNotMatch(layer, /<h[1-6]\b/, 'the inverted layer must not add a heading');

  const text = layer.match(/<p class="hero-spotlight__text hero-line"([^>]*)>([\s\S]*?)<\/p>/);
  assert.ok(text, 'the layer needs a headline line');
  assert.match(text[1], /lang="en"/, 'the English copy must declare its language');
  const plain = text[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const chinese = hero
    .match(/<h1 id="hero-heading"[^>]*>([\s\S]*?)<\/h1>/)[1]
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  assert.match(plain, /^Hello, I'm ziangdotz\.$/, 'the English line drifted');
  assert.match(chinese, /^你好，我是 ziangdotz\.$/, 'the Chinese line drifted');

  /* Both lines are ordinary left-aligned text: same left edge, normal spacing. */
  assert.match(
    text[2],
    /<span class="hero-line__prefix">Hello, I'm<\/span>\s*<span class="hero-line__name">ziangdotz<span class="accent">\.<\/span><\/span>/,
    'the English line must use the shared prefix/name structure'
  );
  assert.match(
    hero.match(/<h1 id="hero-heading"[^>]*>([\s\S]*?)<\/h1>/)[1],
    /<span class="hero-line__prefix">你好，我是<\/span>\s*<span class="hero-line__name">ziangdotz<span class="accent">\.<\/span><\/span>/,
    'the Chinese line must use the shared prefix/name structure'
  );

  const css = read('assets/css/style.css');
  assert.match(
    css,
    /\.hero-line \{[^}]*letter-spacing: 0;[^}]*text-align: left;/,
    'the headline must use normal letter spacing and a left edge'
  );
  /* The backdrop spans the whole hero, not just the left column. */
  assert.match(hero, /<div class="hero-pattern" aria-hidden="true">/, 'the texture is one shared backdrop');
  assert.equal(
    (hero.match(/class="hero-pattern"/g) || []).length,
    1,
    'the backdrop must not be repeated inside a column'
  );
  assert.doesNotMatch(
    hero,
    /hero-spotlight__pattern/,
    'the left column must not carry its own texture'
  );
  /* The liquid area repeats the same texture, inverted, so it reads as the
     same surface turned inside out instead of a flat fill. */
  const invertedTexture = hero.match(
    /<div class="hero-spotlight__layer"[^>]*>[\s\S]*?(<div class="hero-pattern hero-pattern--inverted">[\s\S]*?<\/div>)/
  );
  assert.ok(invertedTexture, 'the inverted layer needs its own texture copy');
  assert.equal(
    (hero.match(/hero-pattern--inverted/g) || []).length,
    1,
    'exactly one inverted texture'
  );
  assert.equal(
    [...invertedTexture[1].matchAll(/<span>/g)].length,
    [...hero.match(/<div class="hero-pattern" aria-hidden="true">[\s\S]*?<\/div>/)[0].matchAll(/<span>/g)].length,
    'the inverted texture must repeat the same rows as the backdrop'
  );
  assert.match(
    css,
    /\.hero-pattern--inverted \{[^}]*color: var\(--bg\);/,
    'the inverted texture must be recoloured with the opposite token'
  );
  /* MiMo's backdrop is sparse: large type, wide tracking, a gap per repeat. */
  const patternRule = css.match(/\.hero-pattern \{[^}]*\}/)[0];
  assert.match(patternRule, /letter-spacing: 0\.3em;/, 'the backdrop needs MiMo-wide tracking');
  assert.match(patternRule, /line-height: var\(--lh-lede\);/, 'the backdrop needs a loose leading');
  assert.match(
    css,
    /\.hero-pattern b \{[^}]*display: inline-block;[^}]*margin-right: 0\.6em;/,
    'each repeat must carry its own gap instead of a separator'
  );
  assert.match(
    hero,
    /<span><b>ziangdotz<\/b><b>ziangdotz<\/b>/,
    'the texture rows must be built from independent repeats'
  );
  /* MiMo washes the texture out behind the type with a radial gradient, so the
     headline reads clean while the grid only shows at the edges. The veil is a
     sibling of the texture: inside it, the texture's own opacity would dilute
     the fade into nothing. */
  assert.match(
    hero,
    /<div class="hero-veil" aria-hidden="true"><\/div>/,
    'the hero needs a dedicated veil layer'
  );
  assert.match(
    css,
    /\.hero-veil \{[^}]*position: absolute;[^}]*inset: 0;[^}]*pointer-events: none;[^}]*background: radial-gradient\(/,
    'the veil must be an absolutely positioned radial gradient'
  );
  assert.match(
    css,
    /\.hero-veil \{[^}]*color-mix\(in srgb, var\(--bg\) 88%, transparent\) 0%/,
    'the veil centre must stay translucent so the texture still reads through'
  );
  assert.match(
    css,
    /\.hero-veil \{[^}]*transparent 100%/,
    'the veil must fade to fully transparent at the edge'
  );
  assert.match(
    css,
    /\.hero-spotlight__layer \.hero-veil \{[^}]*var\(--ink\)/,
    'the inverted veil must use the ink colour'
  );
  /* The veil must not be an opaque disc: that would erase the texture. */
  assert.doesNotMatch(
    css,
    /\.hero-veil \{[^}]*background: radial-gradient\([^;]*var\(--bg\) 0%,/,
    'the veil must never start from a fully opaque page colour'
  );
  assert.match(
    css,
    /\.hero-spotlight__layer \.hero-pattern \{[^}]*z-index: 0;/,
    'the inverted texture must sit under the inverted headline'
  );
  assert.match(
    css,
    /\.hero-spotlight__inner \{[^}]*position: relative;[^}]*z-index: 2;/,
    'the headline column must sit above the inverted texture and veil'
  );
  assert.match(
    css,
    /\.hero-pattern \{[^}]*position: absolute;[^}]*inset: 0;/,
    'the backdrop must be pinned to the whole hero box'
  );
  assert.match(
    css,
    /\.hero-aside \{[^}]*z-index: 3;/,
    'the card must sit above the inverted layer so it stays the focal point'
  );
  /* The inverted layer spans the whole hero, so the circle can fill it. */
  assert.equal(
    (hero.match(/data-hero-spotlight-layer/g) || []).length,
    1,
    'there is one inverted layer for the whole hero'
  );
  assert.match(
    hero,
    /<section class="hero"[^>]*data-hero-spotlight/,
    'the spotlight host is the hero itself'
  );
  assert.match(
    css,
    /\.hero-spotlight__layer \{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 2;/,
    'the inverted layer must cover the whole hero above the texture'
  );
  assert.match(
    css,
    /\.hero-spotlight__inner \{[^}]*grid-template-columns: minmax\(0, 1\.3fr\) minmax\(320px, 0\.7fr\);/,
    'the layer must mirror the hero grid so both lines overlap'
  );
  /* No margin, padding or grid column between prefix and name: one space only. */
  const prefixRule = css.match(/\.hero-line__prefix[^{]*\{[^}]*\}/)[0];
  assert.doesNotMatch(
    prefixRule,
    /margin|padding|width|grid/,
    'the prefix must not add its own spacing; the HTML space is the gap'
  );
  assert.match(
    css,
    /\.hero-spotlight \{[^}]*\n    padding:[^}]*\n  \}/,
    'the hero panel is a padding-only block'
  );
  assert.doesNotMatch(
    css.match(/\.hero-spotlight \{[^}]*\}/)[0],
    /border:|background:/,
    'the hero panel must not add a border or a fill'
  );
  assert.match(
    css,
    /\.hero-spotlight__layer \{[^}]*clip-path: circle\(0px at -300px -300px\);/,
    'the layer must start fully clipped until the pointer arrives'
  );
  assert.match(
    css,
    /\.hero\[data-spotlight-active\] \{[^}]*transform: perspective\(1200px\) rotateX\(-2\.5deg\);/,
    'the hero must tilt in perspective while the pointer is inside'
  );
  assert.match(
    css,
    /@media \(hover: none\), \(pointer: coarse\), \(prefers-reduced-motion: reduce\), \(forced-colors: active\) \{[\s\S]*?\.hero-spotlight__layer \{\s*display: none;/,
    'coarse pointers, reduced motion and forced colours must drop the layer'
  );

  const js = read('assets/js/site.js');
  assert.match(js, /initHeroSpotlight\(\)/, 'the spotlight needs its initialiser');
  assert.match(js, /\(hover: hover\) and \(pointer: fine\)/, 'the effect is pointer-only');
  assert.match(js, /prefers-reduced-motion: reduce/, 'the effect must respect reduced motion');
  /* MiMo-style liquid capsule: trailing points plus a half-circle sweep. */
  assert.match(js, /const TRAIL = 6;/, 'the trail must use six eased points');
  assert.match(
    js,
    /radius = Math\.max\(72, Math\.min\(170, box\.height \* 0\.34\)\);/,
    'the capsule radius must scale with the hero height'
  );
  assert.match(js, /const SEGMENTS = 48;/, 'each half-circle must be swept in 48 steps');
  assert.match(js, /0\.7 - 0\.04 \* i/, 'each trailing point must ease a little slower');
  assert.match(js, /Math\.atan2\(head\.y - tail\.y, head\.x - tail\.x\)/, 'the capsule angle follows head → tail');
  assert.match(js, /return `polygon\(\$\{points\.join\(', '\)\}\)`;/, 'the shape must be written as a polygon clip');
  assert.match(js, /requestAnimationFrame\(render\)/, 'the shape must be animated per frame');
  assert.match(
    js,
    /const EXIT_MS = 460;/,
    'the exit must be a timed, eased slide'
  );
  assert.match(
    js,
    /const dx = last\.x - previous\.x;[\s\S]*?if \(length > 2\) dir = \{ x: dx \/ length, y: dy \/ length \};/,
    'the exit direction must follow the pointer’s last movement'
  );
  assert.match(
    js,
    /const eased = 1 - \(1 - progress\) \*\* 3;/,
    'the exit must ease out instead of snapping'
  );
  assert.match(js, /scale = Math\.sqrt\(1 - eased\);/, 'the capsule must shrink while it exits');
  assert.match(
    js,
    /distance: radius \* 1\.1 \+ 60,/,
    'the exit glide must be short enough to read as leaving from that edge'
  );
});

test('homepage hero shows a GitHub contribution card built from the snapshot', () => {
  const source = read('index.html');
  const data = JSON.parse(read('assets/data/contributions.json'));

  const aside = source.match(/<aside class="ui-card hero-aside"[\s\S]*?<\/aside>/)[0];
  assert.match(aside, /GitHub 贡献/, 'hero aside should be the contribution card');
  assert.match(
    aside,
    /href="https:\/\/github\.com\/ziangdotz"/,
    'the card should link to the GitHub profile'
  );
  assert.doesNotMatch(aside, /ui-definitions/, 'hero aside should not repeat project specs');
  assert.doesNotMatch(aside, /#explore/, 'the contribution card no longer points at the explore list');

  /* Snapshot shape: ordered, unique, and internally consistent. */
  assert.match(data.fetched, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(data.source, 'https://github.com/users/ziangdotz/contributions');
  const dates = data.days.map((day) => day[0]);
  assert.deepEqual(dates, [...dates].sort(), 'snapshot days must be in date order');
  assert.equal(new Set(dates).size, dates.length, 'snapshot days must be unique');
  for (const day of data.days) {
    assert.match(day[0], /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(day[1] >= 0 && day[1] <= 4, `${day[0]}: level out of range`);
    assert.ok(day[2] >= 0, `${day[0]}: negative contribution count`);
  }

  const grid = aside.match(/<div\s+class="contrib-graph__grid"[\s\S]*?<\/div>/)[0];
  const cells = [...grid.matchAll(/class="contrib-cell" data-level="([0-4])"/g)].map((match) =>
    Number(match[1])
  );

  /* The committed snapshot is the only source: the card has to match it. */
  const columns = [];
  let column = [];
  for (const day of data.days) {
    if (new Date(`${day[0]}T00:00:00Z`).getUTCDay() === 0 && column.length) {
      columns.push(column);
      column = [];
    }
    column.push(day);
  }
  columns.push(column);
  const weeks = columns.slice(-26);
  const window = weeks.flat();

  assert.equal(cells.length, window.length, 'the card should render exactly the last 26 weeks');
  assert.deepEqual(
    cells,
    window.map((day) => day[1]),
    'the card levels drifted from the snapshot'
  );

  const monthLabels = [
    ...aside.match(/<div class="contrib-graph__months"[\s\S]*?<\/div>/)[0].matchAll(
      /grid-column: span (\d+)">([A-Z][a-z]{2})</g
    ),
  ].map((match) => [Number(match[1]), match[2]]);
  assert.equal(
    monthLabels.reduce((sum, [span]) => sum + span, 0),
    weeks.length,
    'the month row must span the same weeks as the grid'
  );

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const expectedMonths = [];
  for (const week of weeks) {
    const label = monthNames[Number(week[0][0].slice(5, 7)) - 1];
    const last = expectedMonths.at(-1);
    if (last && last[1] === label) last[0] += 1;
    else expectedMonths.push([1, label]);
  }
  assert.deepEqual(monthLabels, expectedMonths, 'the month row drifted from the snapshot window');

  const label = aside.match(/aria-label="最近 26 周（([^）]+)）共 (\d+) 次贡献，(\d+) 个活跃日。"/);
  assert.ok(label, 'the calendar needs a text alternative');
  assert.equal(label[1], `${window[0][0]} 至 ${window.at(-1)[0]}`);
  assert.equal(Number(label[2]), window.reduce((sum, day) => sum + day[2], 0));
  assert.equal(Number(label[3]), window.filter((day) => day[2] > 0).length);

  let streak = 0;
  let longest = 0;
  for (const day of window) {
    streak = day[2] > 0 ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  assert.match(aside, new RegExp(`>${longest}<`), 'longest streak drifted');
  assert.match(aside, new RegExp(`>${window.reduce((sum, day) => sum + day[2], 0)}<`));
  assert.match(aside, new RegExp(`>${window.filter((day) => day[2] > 0).length}<`));
});

test('homepage explore section is a horizontal accordion', () => {
  const source = read('index.html');

  const accordion = source.match(
    /<div class="explore-accordion">[\s\S]*?sync:explore:end -->/
  )[0];
  const cards = [...accordion.matchAll(/<article\s+class="explore-item[^"]*"[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  const targets = [...accordion.matchAll(/data-explore-target="([^"]+)"/g)].map(
    (match) => match[1]
  );
  const { listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  const expected = listExplore().map((item) => `explore-${item.slug}`);
  assert.deepEqual(targets, expected, 'the accordion must list every explore page in order');
  assert.ok(targets.length >= 4, 'the accordion needs several cards to read as one');
  assert.equal(cards.length, targets.length, 'one card per explore page');

  for (const [index, target] of targets.entries()) {
    const card = cards[index];
    /* Each card owns its header and its body: no separate preview pane. */
    assert.ok(card.includes(`id="${target}"`), `${target}: card needs an id`);
    assert.ok(card.includes(`id="${target}-head"`), `${target}: header needs an id`);
    assert.ok(card.includes(`id="${target}-panel"`), `${target}: body needs an id`);
    assert.match(
      card,
      new RegExp(`aria-controls="${target}-panel"`),
      `${target}: the header must point at its body`
    );
    assert.match(
      card,
      new RegExp(`aria-labelledby="${target}-head"`),
      `${target}: the body must be labelled by its header`
    );
    assert.match(card, /aria-expanded="(true|false)"/, `${target}: needs a disclosure state`);
    assert.match(card, /class="explore-item__art"[\s\S]*?<svg/, `${target}: needs its rail motif`);
    assert.match(card, /class="explore-item__cue"/, `${target}: needs the expand cue`);
    assert.match(
      card,
      /class="explore-item__title">\s*<span class="explore-item__title-text title-text">/,
      `${target}: the title needs an inner span to scroll`
    );
    assert.match(
      card,
      /href="\/pages\/explore%26experiments\/[^"]+\/"/,
      `${target}: needs a link into the page`
    );
    assert.match(card, /class="explore-item__summary"/, `${target}: needs the summary`);
  }

  assert.equal(
    (accordion.match(/aria-expanded="true"/g) || []).length,
    1,
    'exactly one explore card should start expanded'
  );
  assert.equal(
    (accordion.match(/class="explore-item is-active"/g) || []).length,
    1,
    'exactly one card should carry is-active'
  );
  assert.equal(
    (source.match(/role="region"/g) || []).length,
    targets.length,
    'every explore card needs a labelled region'
  );
  /* The old list-plus-preview layout must be gone. */
  assert.doesNotMatch(source, /explore-list|explore-preview|explore-panel/, 'old explore layout removed');

  const css = read('assets/css/style.css');
  assert.match(
    css,
    /\.explore-accordion \{[^}]*display: flex;[^}]*gap: 10px;/,
    'the cards must sit in one row'
  );
  assert.match(css, /\.explore-item \{[^}]*flex: 1 1 0;/, 'collapsed cards share the row');
  assert.match(css, /\.explore-item\.is-active \{[^}]*flex: 4 1 0;/, 'the active card must grow');
  assert.match(
    css,
    /\.explore-item \{[^}]*transition:[^}]*flex 500ms cubic-bezier\(0\.23, 1, 0\.32, 1\)/,
    'the growth must animate through flex'
  );
  /* The rail motif and the body share one slot, so the swap cannot jump. */
  assert.match(
    css,
    /\.explore-item\.is-active \.explore-item__art \{[^}]*flex-grow: 0;/,
    'the motif must give up its space when the card opens'
  );
  assert.match(
    css,
    /\.explore-item\.is-active \.explore-item__body \{[^}]*flex-grow: 1;/,
    'the body must claim the space the motif gave up'
  );
  assert.match(
    css,
    /@media \(max-width: 960px\)[\s\S]*?\.explore-accordion \{[^}]*flex-direction: column;/,
    'the accordion must stack on narrow screens'
  );

  /* Titles are one line; overflow scrolls instead of wrapping. */
  assert.match(
    css,
    /\.explore-item__title,\n\s*\.project-item__title \{[^}]*white-space: nowrap;/,
    'titles stay on one line'
  );
  assert.match(
    css,
    /\.explore-item__title,\n\s*\.project-item__title \{[^}]*overflow: hidden;/,
    'a long title is clipped, not wrapped'
  );
  assert.match(
    css,
    /\.explore-item__title,\n\s*\.project-item__title \{[^}]*align-self: stretch;/,
    'the title must span its box, or the overflow cannot be measured'
  );
  assert.match(css, /@keyframes title-scroll/, 'overflowing titles need the marquee');
  assert.match(
    css,
    /\.explore-item__title\[data-overflow\] \.title-text,\n\s*\.project-item__title\[data-overflow\] \.title-text \{[^}]*animation: title-scroll/,
    'only an overflowing title may animate'
  );
  assert.match(
    css,
    /\.project-grid\[data-offscreen\] \.title-text \{[^}]*animation-play-state: paused;/,
    'project marquees must pause off-screen too'
  );
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.explore-item__title,\n\s*\.project-item__title \{[^}]*overflow-x: auto;/,
    'reduced motion must fall back to manual scrolling'
  );
  assert.doesNotMatch(css, /-webkit-line-clamp: 2/, 'the old two-line clamp must be gone');
  assert.doesNotMatch(
    css,
    /\.project-item__title \{[^}]*overflow-wrap: anywhere;/,
    'a repository name must not break mid-word'
  );

  const js = read('assets/js/site.js');
  assert.match(js, /querySelector\('\.explore-accordion'\)/, 'the script targets the accordion');
  assert.match(js, /closest\('\.explore-item'\)/, 'each header owns its card');
  assert.match(js, /setAttribute\('aria-expanded'/, 'the script must keep the disclosure state');
});

test('explore cards open on hover without a reflow cascade', () => {
  const source = read('assets/js/site.js');
  /* Scope to the accordion function: the hero spotlight legitimately uses
     pointerenter, and that is a different interaction. */
  const start = source.indexOf('function initExploreTabs');
  assert.ok(start !== -1, 'the accordion initialiser is missing');
  const js = source.slice(start, source.indexOf('document.addEventListener(\'DOMContentLoaded\''));

  /* Hover must be driven by pointermove, not pointerenter: opening a card
     resizes its siblings, the layout slides under a stationary cursor, and
     Chromium then fires pointerenter on whatever card lands there — which
     opens that one, which resizes again. */
  assert.match(
    js,
    /accordion\.addEventListener\('pointermove'/,
    'hover must be driven by pointermove'
  );
  assert.doesNotMatch(
    js,
    /addEventListener\('pointerenter'/,
    'pointerenter would cascade: a reflow fires it under a still cursor'
  );
  assert.match(
    js,
    /event\.pointerType !== 'mouse' && event\.pointerType !== 'pen'/,
    'touch must not open on move'
  );
  assert.match(js, /event\.buttons !== 0/, 'a drag must not open a card mid-scroll');
  assert.match(
    js,
    /matches\(':focus-visible'\)/,
    'keyboard focus is the hover equivalent, a mouse click must not double-fire'
  );
  /* An open card is a plain link again, so a second click can enter the page. */
  assert.match(
    js,
    /if \(isOpen\(\)\) return;\n\s*event\.preventDefault\(\);/,
    'an open card must let the header navigate'
  );
});

test('every page applies a stored theme before first paint', () => {
  const snippets = new Set();

  for (const page of pages) {
    if (isRedirectStub(page)) continue;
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

test('the theme toggle flips the visible theme in one click', () => {
  const source = read('assets/js/site.js');

  /* A three-state cycle would make a dark page need two clicks to reach light. */
  assert.doesNotMatch(source, /MODES/, 'the toggle must not cycle through a mode list');
  assert.match(
    source,
    /explicit = effectiveTheme\(\) === 'dark' \? 'light' : 'dark'/,
    'a plain click must switch to the opposite of what is on screen'
  );
  assert.match(source, /event\.shiftKey/, 'Shift + click must still restore the system preference');
  assert.match(
    source,
    /if \(explicit\) window\.localStorage\.setItem\(storageKey, explicit\);\s*else window\.localStorage\.removeItem\(storageKey\);/,
    'the stored preference must mirror the explicit theme'
  );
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
    if (isRedirectStub(page)) continue;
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
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
    match[1].replace(/&amp;/g, '&')
  );
  assert.ok(locations.length >= 1);

  for (const location of locations) {
    const url = new URL(location);
    /* Content paths are percent-encoded (a directory is named after its
       title), and a directory URL resolves to its `index.html`. */
    let file =
      url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (file.endsWith('/')) file += 'index.html';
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
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
      const url = new URL(match[1].replace(/&amp;/g, '&'));
      return url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    })
  );

  /* A directory URL and its `index.html` are the same page; the sitemap uses
     the directory form because that is the canonical shape of a `pages/` item. */
  const isListed = (page) =>
    listed.has(page) || (page.endsWith('/index.html') && listed.has(page.slice(0, -'index.html'.length)));

  for (const page of indexable) {
    /* Redirect stubs are `noindex` by design: they exist for old links, and
       listing them would compete with the pages they point at. */
    if (isRedirectStub(page)) continue;
    assert.ok(isListed(page), `${page} is missing from sitemap.xml`);
  }
});

test('share metadata points at real images', () => {
  for (const page of pages) {
    if (isRedirectStub(page)) continue;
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
    if (isRedirectStub(page)) continue;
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
    /* The feed is XML, so `&` in a URL is written as `&amp;`. */
    const escaped = article.url.replace(/&/g, '&amp;').replace(/[.]/g, '\\.');
    assert.match(feed, new RegExp(`<id>${escaped}</id>`), `${article.slug}: missing feed id`);
    assert.match(feed, new RegExp(`<link href="${escaped}"`), `${article.slug}: missing feed link`);

    /* The rendered page carries the generated head metadata. */
    const page = article.file.replace(/正文\.md$/, 'index.html');
    const source = read(page);
    assert.match(source, /<link rel="canonical" href="https:\/\/ziangdotz\.github\.io\//, page);
    assert.match(source, /<meta name="description" content="[^"]+"/, `${page}: missing description`);
  }
});

test('sitemap lastmod follows article and explore metadata', () => {
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  /* Keyed by the generated page, which is what the sitemap lists. */
  const articles = new Map(
    [...listArticles(), ...listExplore()].map((article) => [
      article.file.replace(/(?:正文\.md|page\.html)$/, 'index.html'),
      article,
    ])
  );
  const sitemap = read('sitemap.xml');
  const entries = [
    ...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g),
  ];
  assert.ok(entries.length >= 1, 'sitemap entries must declare lastmod');

  for (const [, rawLocation, lastmod] of entries) {
    assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, `${rawLocation}: malformed lastmod ${lastmod}`);
    const url = new URL(rawLocation.replace(/&amp;/g, '&'));
    let file =
      url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (file.endsWith('/')) file += 'index.html';
    if (file === 'index.html') continue;
    const article = articles.get(file);
    assert.ok(article, `${rawLocation}: sitemap entry has no article metadata`);
    assert.equal(lastmod, article.updated, `${rawLocation}: lastmod drifted from metadata`);
  }
});

test('content sources are templates, not pages', () => {
  /* Articles are authored as Markdown with front matter; explore pages are
     fragments. Neither carries chrome: `sync` wraps them. */
  const article = read('templates/article.md');
  assert.match(article, /^#\s+/m, 'article template should show the heading convention');
  assert.match(article, /^---$/m, 'article template needs front matter');
  for (const field of ['title', 'summary', 'date', 'category', 'minutes', 'kicker']) {
    assert.match(article, new RegExp(`^${field}:`, 'm'), `article template is missing ${field}`);
  }
  assert.doesNotMatch(article, /<!doctype html>/i, 'a Markdown template has no doctype');
  assert.doesNotMatch(article, /class="site-header"/, 'the shell is generated, not authored');

  const explore = read('templates/explore.html');
  assert.match(explore, /^---$/m, 'explore template needs front matter');
  for (const field of ['title', 'summary', 'date', 'kicker']) {
    assert.match(explore, new RegExp(`^${field}:`, 'm'), `explore template is missing ${field}`);
  }
  assert.doesNotMatch(explore, /<!doctype html>/i, 'an explore fragment has no doctype');
  assert.doesNotMatch(explore, /class="site-header"/, 'the shell is generated, not authored');

  /* Every generated page carries the shared chrome, and it matches the
     homepage once hrefs are normalised away. */
  const reference = read('index.html');
  const boot = (source) => {
    const match = source.match(/<script data-theme-bootstrap>([\s\S]*?)<\/script>/);
    assert.ok(match, 'missing inline theme bootstrap');
    return match[1].replace(/\s+/g, ' ').trim();
  };
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  const generated = [
    ...listArticles().map((item) => item.file.replace(/正文\.md$/, 'index.html')),
    ...listExplore().map((item) => item.file.replace(/page\.html$/, 'index.html')),
  ];

  for (const page of generated) {
    const source = read(page);
    assert.equal(boot(source), boot(reference), `${page}: theme bootstrap drifted`);
    for (const [tag, className] of [
      ['header', 'site-header'],
      ['footer', 'ui-container site-footer'],
    ]) {
      assert.equal(
        normalizeChrome(chrome(source, tag, className)),
        normalizeChrome(chrome(reference, tag, className)),
        `${page}: <${tag}> drifted from the shared layout`
      );
    }
  }
});

test('content lives in pages/, one directory per item, named after its title', () => {
  const { listArticles, listExplore, PAGES_DIR, COLLECTIONS } = require(
    join(root, 'scripts/lib/articles.cjs')
  );
  const articles = listArticles();
  const explore = listExplore();
  assert.ok(articles.length >= 1 && explore.length >= 1, 'both collections need content');

  for (const item of [...articles, ...explore]) {
    const folder = item.collection === 'notes' ? COLLECTIONS.notes : COLLECTIONS.explore;
    const dir = `${PAGES_DIR}/${folder}/${item.directory}`;
    assert.ok(existsSync(join(root, dir)), `${item.title}: missing directory ${dir}`);
    assert.equal(item.directory, item.title, 'the directory name is the title');
    assert.ok(existsSync(join(root, dir, 'img')), `${dir}: missing img/`);
  }

  /* Articles are Markdown with images beside them; explore pages are markup
     with their own assets. */
  for (const article of articles) {
    assert.ok(article.file.endsWith('/正文.md'), `${article.title}: body must be 正文.md`);
    assert.ok(existsSync(join(root, article.file)), `${article.file} is missing`);
    assert.ok(
      existsSync(join(root, article.file.replace(/正文\.md$/, 'index.html'))),
      `${article.title}: 正文.md was never rendered`
    );
  }
  for (const item of explore) {
    assert.ok(item.file.endsWith('/page.html'), `${item.title}: page must be page.html`);
    assert.ok(
      existsSync(join(root, item.file.replace(/page\.html$/, 'index.html'))),
      `${item.title}: page.html was never rendered`
    );
  }
});

test('rendered article pages match their Markdown', () => {
  const { listArticles } = require(join(root, 'scripts/lib/articles.cjs'));

  for (const article of listArticles()) {
    const page = read(article.file.replace(/正文\.md$/, 'index.html'));
    const markdown = read(article.file);

    /* Every heading in the body becomes an h2 with an id, and every id in the
       TOC resolves to one. */
    const body = page.match(/<div class="prose">([\s\S]*?)<\/div>\s*<footer class="article-footer">/);
    assert.ok(body, `${article.title}: missing prose block`);

    const headingIds = [...body[1].matchAll(/<h2 id="([^"]+)"/g)].map((match) => match[1]);
    const tocIds = [...page.matchAll(/<a href="#(h-[^"]+)">/g)].map((match) => match[1]);
    assert.deepEqual(tocIds, headingIds, `${article.title}: TOC must follow the headings`);

    /* No Markdown syntax leaked into the output. */
    assert.doesNotMatch(body[1], /\*\*[^*]+\*\*/, `${article.title}: unrendered bold`);
    assert.doesNotMatch(body[1], /^#{1,6}\s/m, `${article.title}: unrendered heading`);
    assert.doesNotMatch(body[1], /\[[^\]]+\]\([^)]+\)/, `${article.title}: unrendered link`);

    /* Front matter is stripped, and the body is actually present. */
    assert.doesNotMatch(page, /^---$/m, `${article.title}: front matter leaked into the page`);
    assert.ok(body[1].trim().length > 200, `${article.title}: rendered body is suspiciously short`);
    assert.ok(markdown.includes(article.summary), `${article.title}: summary must come from the source`);
  }
});

test('old URLs keep working through redirect stubs', () => {
  const { listArticles, listExplore, pageHref } = require(join(root, 'scripts/lib/articles.cjs'));
  const all = [...listArticles(), ...listExplore()];
  const stubs = pages.filter((page) => isRedirectStub(page));
  assert.ok(stubs.length >= all.length, 'every moved page needs a stub');

  for (const stub of stubs) {
    const source = read(stub);
    assert.match(source, /^<!doctype html>/i, `${stub}: missing doctype`);
    assert.match(source, /<meta http-equiv="refresh"/, `${stub}: missing meta refresh`);
    assert.match(source, /rel="canonical"/, `${stub}: missing canonical`);
    assert.match(source, /name="robots" content="noindex, follow"/, `${stub}: must not be indexed`);

    /* The target has to be a page that exists. */
    const target = source.match(/http-equiv="refresh" content="0; url=([^"]+)"/)[1];
    const href = target.replace(/&amp;/g, '&');
    const file = `${decodeURIComponent(href).replace(/^\//, '')}index.html`;
    assert.ok(existsSync(join(root, file)), `${stub}: redirect target ${href} does not exist`);
  }

  /* And the canonical of every stub points at the new location. */
  for (const item of all) {
    const expected = item.url.replace(/&/g, '&amp;');
    const stub = stubs.find((page) => read(page).includes(`<link rel="canonical" href="${expected}"`));
    assert.ok(stub, `${item.title}: no stub points at ${item.url}`);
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
