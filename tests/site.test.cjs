const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const { dirname, join, relative, resolve } = require('node:path');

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

/* Explore detail pages are independent documents: their source owns the whole
   body and the generator only adds the shared head (meta/theme/styles/scripts).
   They deliberately do not carry the site header/footer chrome. */
const { listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
const exploreDetailPages = new Set(
  listExplore().map((item) => item.file.replace(/page\.html$/, 'index.html'))
);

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

  assert.match(source, /class="ui-button"[^>]*href="\/#writing"[^>]*>浏览文章</, '404 offers writing instead of projects');
  assert.doesNotMatch(source, /浏览项目/);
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

test('shared pages keep one header and footer while explore detail pages own their layout', () => {
  const reference = read('index.html');

  for (const [tag, className] of [
    ['header', 'site-header'],
    ['footer', 'ui-container site-footer'],
  ]) {
    const expected = normalizeChrome(chrome(reference, tag, className));

    for (const page of pages) {
      const source = read(page);
      if (exploreDetailPages.has(page)) {
        assert.doesNotMatch(
          source,
          /class="site-header"|class="ui-container site-footer"/,
          `${page}: explore detail page must not inject site chrome`
        );
        continue;
      }
      assert.equal(
        normalizeChrome(chrome(source, tag, className)),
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

test('homepage previews the first four repositories as project cards', () => {
  const source = read('index.html');
  const snapshot = JSON.parse(read('assets/data/repos.json'));
  const limit = 4;

  const cards = [...source.matchAll(/<article class="project-item[^"]*"[^>]*>[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(
    cards.length,
    Math.min(snapshot.repos.length, limit),
    `the homepage shows at most ${limit} project cards`
  );
  assert.ok(cards.length >= 1, 'the project section must not be empty');

  const snapshotNames = snapshot.repos.map((repo) => repo.name);

  for (const [index, card] of cards.entries()) {
    const repo = snapshot.repos[index];

    /* Order and identity follow the snapshot exactly. */
    assert.match(card, new RegExp(`PROJECT / ${String(index + 1).padStart(3, '0')}`));
    assert.ok(
      card.includes(`data-repo="${repo.name}"`),
      `${repo.name}: the card needs a stable hook for client redraws`
    );
    assert.ok(
      card.includes(`<a class="project-item__link" href="${repo.url}" target="_blank" rel="noopener noreferrer">`),
      `${repo.name}: the title must link to its repository in a new window`
    );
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
    if (repo.commit) {
      const commitLink =
        `<a class="project-commit" href="${repo.url}/commit/${repo.commit}" ` +
        `target="_blank" rel="noopener noreferrer">` +
        `<span class="mono" lang="en">${repo.commit.slice(0, 7)}</span>` +
        `<span class="visually-hidden">（新窗口打开）</span></a>`;
      assert.ok(
        card.includes(`class="project-description">最新提交 ${commitLink}</span>`),
        `${repo.name}: the description line must show the latest commit id as a link`
      );
      const titleLink = card.match(/<a class="project-item__link"[\s\S]*?<\/a>/);
      assert.ok(titleLink, `${repo.name}: the title link must close on its own`);
      assert.ok(
        !titleLink[0].includes('project-commit') && !/<a\b/.test(titleLink[0].slice(titleLink[0].indexOf('>') + 1)),
        `${repo.name}: the commit link must not be nested inside the repository link`
      );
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
    assert.match(repo.commit, /^(?:[0-9a-f]{40})?$/, `${repo.name}: malformed latest commit id`);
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
    /\.project-item__inner \{[^}]*display: grid;[^}]*grid-template-columns: minmax\(0, 1fr\) clamp\(200px, 42%, 260px\);/,
    'the card must keep copy on the left and the panel on the right'
  );
  assert.match(
    css,
    /\.project-commit \{[^}]*color: var\(--accent\);[^}]*text-decoration: none;/,
    'the commit id is a real link styled with palette tokens'
  );
  assert.match(
    css,
    /\.project-commit:hover \{[^}]*color: var\(--accent-hover\);[^}]*text-decoration: underline;/,
    'the commit link must respond on hover'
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

test('homepage caps previews and links to archives only when truncated', () => {
  const source = read('index.html');
  const snapshot = JSON.parse(read('assets/data/repos.json'));
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  const articles = listArticles();
  const explore = listExplore();
  const sections = [
    { key: 'writing', total: articles.length, limit: 4, unit: '篇', archive: 'writing.html' },
    { key: 'projects', total: snapshot.repos.length, limit: 4, unit: '个', archive: 'projects.html' },
    { key: 'explore', total: explore.length, limit: 5, unit: '条', archive: 'explore.html' },
  ];

  for (const section of sections) {
    const region = source.match(
      new RegExp(`<!-- sync:${section.key}-more:start -->([\\s\\S]*?)<!-- sync:${section.key}-more:end -->`)
    )[1];
    if (section.total > section.limit) {
      assert.match(region, new RegExp(`href="/${section.archive}"`), `${section.key}: missing archive link`);
      assert.ok(
        region.includes(`查看全部 ${section.total} ${section.unit}`),
        `${section.key}: link must state the full count`
      );
    } else {
      assert.equal(region.trim(), '', `${section.key}: no archive link until the preview is truncated`);
    }
  }

  const asides = [...source.matchAll(/<div class="section-aside">([\s\S]*?)<\/div>/g)].map(
    (match) => match[1]
  );
  assert.equal(asides.length, sections.length, 'each homepage section needs one aside');
  for (const [index, aside] of asides.entries()) {
    const section = sections[index];
    const noteAt = aside.indexOf('class="section-note"');
    const moreAt = aside.indexOf('class="ui-text-link section-more"');
    assert.ok(noteAt !== -1, `${section.key}: missing section note`);
    if (section.total > section.limit) {
      assert.ok(
        moreAt !== -1 && moreAt < noteAt,
        `${section.key}: archive link must sit above the section note`
      );
    } else {
      assert.equal(moreAt, -1, `${section.key}: unexpected archive link`);
    }
  }

  const css = read('assets/css/style.css');
  assert.match(
    css,
    /\.section-more \{[^}]*min-height: 0;[^}]*font-size: var\(--fs-xs\);[^}]*line-height: var\(--lh-label\);/,
    'the section more link must stay within the heading row height'
  );

  const homeRepos = [...source.matchAll(/data-repo="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(
    homeRepos,
    snapshot.repos.slice(0, 4).map((repo) => repo.name),
    'the homepage shows the first four repositories in snapshot order'
  );
  assert.equal(
    [...source.matchAll(/<article class="post-item">/g)].length,
    Math.min(articles.length, 4),
    'the homepage shows at most four writing cards'
  );
  assert.equal(
    [...source.matchAll(/data-explore-target="/g)].length,
    Math.min(explore.length, 5),
    'the homepage shows at most five explore cards'
  );
});

test('archive pages render every item behind the homepage previews', () => {
  const { listArticles, listExplore, exploreHref, escapeHtml, escapeXml, normalizeFacets } = require(
    join(root, 'scripts/lib/articles.cjs')
  );
  const articles = listArticles();
  const explore = listExplore();
  const snapshot = JSON.parse(read('assets/data/repos.json'));

  const writing = read('writing.html');
  assert.match(writing, /<h1 id="archive-heading">全部文章<\/h1>/);
  assert.match(writing, /<section class="archive" data-archive="writing"/);
  assert.match(writing, /<div class="archive-toolbar" data-archive-toolbar role="search" aria-label="筛选全部文章" hidden>/);
  assert.match(writing, /href="\/index.html#writing" aria-current="location">writing<\/a>/);
  assert.match(writing, /href="\/index.html#writing">← 返回首页 · 文章<\/a>/);
  assert.equal((writing.match(/aria-current="location"/g) || []).length, 1);
  const writingCards = [...writing.matchAll(/<article class="archive-item"[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(writingCards.length, articles.length, 'writing archive lists every article');
  const writingFacets = normalizeFacets(articles.flatMap((article) => article.facets));
  assert.equal(
    [...writing.matchAll(/class="ui-chip archive-chip"/g)].length,
    writingFacets.length,
    'each article facet gets one filter chip'
  );
  for (const [index, article] of articles.entries()) {
    const card = writingCards[index];
    assert.ok(card.includes(`href="${article.href}"`), `${article.title}: archive link`);
    assert.ok(card.includes(article.title), `${article.title}: archive title`);
    assert.ok(
      card.includes(`data-facets="${escapeXml(JSON.stringify(article.facets))}"`),
      `${article.title}: unified facets`
    );
    assert.ok(
      card.includes(`data-search="${escapeXml(article.search)}"`),
      `${article.title}: search index`
    );
    assert.match(card, /class="post-item__cover" data-cover="(16:9|4:3)" aria-hidden="true"/);
    assert.match(card, /<svg viewBox="0 0 (160 90|120 90)"/);
    assert.match(card, /<div class="archive-item__body">/, 'card body is a valid container around the heading');
  }

  const explorePage = read('explore.html');
  assert.match(explorePage, /<h1 id="archive-heading">全部探索<\/h1>/);
  assert.match(explorePage, /<section class="archive" data-archive="explore"/);
  assert.match(explorePage, /<div class="archive-toolbar" data-archive-toolbar role="search" aria-label="筛选全部探索" hidden>/);
  assert.match(explorePage, /<div class="archive-list archive-list--explore" data-archive-list>/, 'explore archive uses the gallery grid');
  assert.match(explorePage, /href="\/index.html#explore" aria-current="location">explore<\/a>/);
  assert.match(explorePage, /href="\/index.html#explore">← 返回首页 · 探索<\/a>/);
  assert.equal((explorePage.match(/aria-current="location"/g) || []).length, 1);
  const exploreCards = [...explorePage.matchAll(/<article class="archive-item"[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(exploreCards.length, explore.length, 'explore archive lists every explore page');
  for (const [index, item] of explore.entries()) {
    const card = exploreCards[index];
    assert.ok(
      card.includes(`href="${escapeHtml(exploreHref(item))}"`),
      `${item.title}: archive link`
    );
    assert.match(
      card,
      /<a class="archive-item__link" href="[^"]+" target="_blank" rel="noopener noreferrer">/,
      `${item.title}: explore archive cards open a new tab`
    );
    assert.match(
      card,
      /<span class="visually-hidden">（新窗口打开）<\/span>/,
      `${item.title}: new-tab hint`
    );
    assert.ok(card.includes(item.title), `${item.title}: archive title`);
    assert.ok(
      card.includes(`data-facets="${escapeXml(JSON.stringify(item.facets))}"`),
      `${item.title}: unified facets`
    );
    assert.ok(
      card.includes(`data-search="${escapeXml(item.search)}"`),
      `${item.title}: search index`
    );
    assert.match(card, /class="post-item__cover" data-cover="16:9" aria-hidden="true"/);
    assert.match(card, /<svg viewBox="0 0 160 90"/);
    assert.match(card, /<div class="archive-item__body">/);
  }

  const projectsPage = read('projects.html');
  assert.match(projectsPage, /<h1 id="archive-heading">全部项目<\/h1>/);
  assert.match(projectsPage, /<section class="archive" data-archive="projects"/);
  assert.match(projectsPage, /<div class="archive-toolbar" data-archive-toolbar role="search" aria-label="筛选全部项目" hidden>/);
  assert.match(projectsPage, /href="\/index.html#projects" aria-current="location">projects<\/a>/);
  assert.match(projectsPage, /href="\/index.html#projects">← 返回首页 · 项目<\/a>/);
  assert.equal((projectsPage.match(/aria-current="location"/g) || []).length, 1);
  assert.match(projectsPage, /class="project-grid" data-archive-list/);
  const projectCards = [...projectsPage.matchAll(/<article class="project-item[^"]*"[^>]*>[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(projectCards.length, snapshot.repos.length, 'projects archive lists every repository');
  const languages = [...new Set(snapshot.repos.map((repo) => repo.language).filter(Boolean))];
  for (const language of languages) {
    assert.ok(projectsPage.includes(`<option value="${language}">${language}</option>`));
  }
  for (const [index, repo] of snapshot.repos.entries()) {
    const card = projectCards[index];
    assert.match(card, /data-archive-item/);
    assert.ok(card.includes(`data-language="${repo.language || ''}"`));
    assert.match(card, /data-status="(?:active|paused|archived)"/);
    assert.match(card, new RegExp(`data-search="[^"]*${repo.name.toLowerCase()}`));
    assert.ok(
      card.includes(`data-facets="${escapeXml(JSON.stringify(repo.topics || []))}"`),
      `${repo.name}: topics become facets`
    );
    if (repo.archived) assert.match(card, /data-status="archived"/);
  }

  /* Without JS the toolbar stays hidden and every card is present and visible. */
  for (const page of [writing, explorePage, projectsPage]) {
    assert.match(page, /data-archive-empty hidden/);
    assert.match(page, /data-archive-reset disabled/);
    assert.doesNotMatch(page, /<article[^>]*\bhidden\b/, 'cards are never hidden in the source');
  }
});

test('facets unify article categories and explore tags', () => {
  const {
    listArticles,
    listExplore,
    normalizeFacets,
    normalizeSearch,
  } = require(join(root, 'scripts/lib/articles.cjs'));
  assert.deepEqual(
    normalizeFacets([' 设计 ', '设计', '色彩', '', 'Deep', 'deep']),
    ['设计', '色彩', 'Deep'],
    'facets trim, drop blanks and de-duplicate case-insensitively in order'
  );

  for (const article of listArticles()) {
    assert.deepEqual(article.facets, normalizeFacets([article.category, ...article.tags]));
    assert.equal(article.facets[0], article.category, 'the category leads the article facets');
    assert.equal(
      article.search,
      normalizeSearch([article.directory, article.summary, article.category, article.tags, article.kicker])
    );
  }
  for (const item of listExplore()) {
    assert.deepEqual(item.facets, normalizeFacets([item.tag, ...item.tags]));
    if (item.tag) assert.ok(item.facets.includes(item.tag), 'the primary tag leads explore facets');
    assert.equal(
      item.search,
      normalizeSearch([item.directory, item.summary, item.tag, item.tags, item.kicker])
    );
  }
  assert.match(read('templates/explore.html'), /# tags:/, 'explore template documents optional tags');
});

test('detail pages have no archive back labels', () => {
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  for (const article of listArticles()) {
    const page = read(article.file.replace(/正文\.md$/, 'index.html'));
    assert.doesNotMatch(
      page,
      /返回全部文章|href="\/writing\.html">←/,
      `${article.title}: article detail must not inject a back label`
    );
  }
  for (const item of listExplore()) {
    const page = read(item.file.replace(/page\.html$/, 'index.html'));
    assert.doesNotMatch(
      page,
      /返回全部探索|href="\/explore\.html">←/,
      `${item.title}: explore detail is independent and has no generated back label`
    );
  }
  assert.doesNotMatch(
    read('templates/explore.html'),
    /返回全部探索|href="\/explore\.html">←/,
    'the explore starter must not prescribe a back label'
  );
});

test('archive filtering enhances server-rendered cards in place', () => {
  const source = read('assets/js/site.js');
  const start = source.indexOf('function initArchiveFilters');
  assert.ok(start !== -1, 'archive filter initialiser is missing');
  const block = source.slice(start, source.indexOf('* GitHub contribution refresh', start));
  assert.match(block, /querySelectorAll\('\[data-archive\]'\)/);
  assert.match(block, /toolbar\.hidden = false/, 'the toolbar is revealed only after JS attaches');
  assert.match(block, /selected\.size === 0 \|\| data\.facets\.some\(/, 'tags combine with OR');
  assert.match(block, /tokens\.length === 0 \|\| tokens\.every\(/, 'search words combine with AND');
  assert.match(block, /data\.language === language\.value/);
  assert.match(block, /data\.status === status\.value/);
  assert.match(block, /data-archive-empty/);
  assert.match(block, /data-archive-reset/);
  assert.match(block, /setAttribute\('aria-pressed'/);
  assert.match(block, /replaceState/, 'filter state mirrors into the URL');
  assert.match(block, /params\.getAll\('tag'\)/, 'shared filter URLs restore selected tags');
  assert.match(source, /initArchiveFilters\(\)/, 'filters initialise with the rest of the page');

  const css = read('assets/css/style.css');
  assert.match(css, /\.archive-toolbar \{[^}]*display: flex;/);
  assert.match(css, /\.archive-search \{[\s\S]*?flex: 1 1 260px;/, 'search shares the row with selects');
  assert.match(css, /\.archive-toolbar__row > \.archive-search:only-child \{[^}]*flex: 0 1 560px;/, 'solo search fields stay compact on desktop');
  assert.match(css, /@media \(max-width: 720px\) \{[\s\S]*?\.archive-toolbar__row > \.archive-search:only-child \{[^}]*flex: 1 1 100%;/, 'solo search fields return to full width on narrow screens');
  assert.match(css, /\.archive-item__link \{[^}]*display: grid;/);
  assert.match(css, /\.archive-chip\[aria-pressed='true'\] \{[^}]*background: var\(--accent-soft\);/);
  assert.match(css, /@media \(pointer: coarse\) \{[\s\S]*?\.archive-chip \{[\s\S]*?min-height: 44px;/);
  assert.match(css, /\.ui-text-link \{[^}]*padding: 0;[^}]*border: 0;[^}]*background: transparent;/, 'text-link button resets native button chrome');
  assert.match(css, /\.archive-fieldset \{[^}]*display: block;/, 'the fieldset legend needs a normal block flow');
  assert.match(css, /\.archive-chips \{[^}]*margin-top: 6px;/, 'chips keep the same label gap as inputs');
  assert.match(css, /\.archive-item:hover \.post-item__cover \{[^}]*border-color: var\(--border-strong\);/, 'archive covers follow the card hover border');
  assert.match(css, /@media \(max-width: 720px\) \{[\s\S]*?\.archive-item__link \{[^}]*padding: 18px 20px;[^}]*gap: 14px;/, 'archive rows tighten like homepage article cards');
  assert.match(css, /\.archive-list--explore \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/, 'explore archive is a three-column gallery');
  assert.match(css, /\.archive-list--explore \.archive-item__link \{[^}]*flex-direction: column;/, 'explore cards stack cover over copy');
  assert.match(css, /\.archive-list--explore \.archive-item__link \.post-item__cover \{[^}]*order: -1;/, 'explore covers lead the card at every width');
  assert.match(css, /@media \(max-width: 960px\) \{[\s\S]*?\.archive-list--explore \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/, 'explore archive falls to two columns on tablets');
  assert.match(css, /@media \(max-width: 480px\) \{[\s\S]*?\.archive-list--explore \{[^}]*grid-template-columns: minmax\(0, 1fr\);/, 'explore archive falls to one column on phones');
  assert.match(css, /@media \(max-width: 480px\) \{[\s\S]*?\.archive-item \.post-item__cover \{[^}]*order: 0;/, 'archive covers sit below the copy on narrow screens');
  assert.match(css, /@media \(max-width: 480px\) \{[\s\S]*?\.archive-list--explore \.archive-item__link \.post-item__cover \{[^}]*order: -1;/, 'explore covers keep leading the card on phones');
  assert.match(block, /显示 \$\{visible\} \/ 共 \$\{totalLabel\}/, 'filtered count includes 共');
  assert.match(block, /addEventListener\('search'/, 'native search clear and Enter apply immediately');
  assert.match(block, /shouldRefocus[\s\S]*?firstLink\.focus\(\{ preventScroll: true \}\)/, 'resetting hands focus to the first restored card');
});

test('repository snapshots carry each latest commit id', () => {
  const snapshot = JSON.parse(read('assets/data/repos.json'));
  const { parseCommit, parse } = require('../scripts/repos.cjs');
  assert.match(snapshot.fetched, /^\d{4}-\d{2}-\d{2}$/);

  for (const repo of snapshot.repos) {
    assert.match(repo.commit, /^(?:[0-9a-f]{40})?$/, `${repo.name}: malformed latest commit id`);
    if (repo.commit) {
      /* Every public repository lives on the full archive page. */
      const card = read('projects.html').match(
        new RegExp(`<article class="project-item[^"]*"[^>]*>(?:(?!</article>)[\\s\\S])*?${repo.name}[\\s\\S]*?</article>`)
      );
      assert.ok(card, `${repo.name}: missing project card`);
      assert.ok(card[0].includes(repo.commit.slice(0, 7)), `${repo.name}: card must show the commit id`);
    }
  }

  assert.equal(
    parseCommit(JSON.stringify([{ sha: 'a'.repeat(40) }])),
    'a'.repeat(40),
    'a 40-hex SHA is accepted'
  );
  assert.equal(parseCommit('[]'), '', 'an empty history yields no commit id');
  assert.equal(parseCommit('not json'), '', 'malformed responses are ignored');
  assert.equal(parseCommit(JSON.stringify([{ sha: 'short' }])), '', 'only full SHAs are accepted');

  const parsed = parse(
    JSON.stringify([
      {
        name: 'demo',
        fork: false,
        archived: false,
        pushed_at: '2026-12-01T00:00:00Z',
        html_url: 'https://github.com/ziangdotz/demo',
      },
    ])
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].commit, '', 'parse() starts without a commit id until fetched');
});

test('every post card carries a themed inline cover', () => {
  const source = read('index.html');
  const { listArticles } = require(join(root, 'scripts/lib/articles.cjs'));
  const articles = listArticles().slice(0, 4);

  const cards = [...source.matchAll(/<article class="post-item">[\s\S]*?<\/article>/g)].map(
    (match) => match[0]
  );
  assert.equal(cards.length, articles.length, 'one card per article shown on the homepage');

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

  /* Both lines are ordinary centered text: same box, normal spacing. */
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
    /\.hero-line \{[^}]*letter-spacing: 0;[^}]*text-align: center;/,
    'the headline must use normal letter spacing and be centered in its column'
  );
  assert.match(
    css,
    /\.hero-spotlight__text \{[^}]*text-align: center;/,
    'the inverted English line must be centered in the same column'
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
  /* The prefix reserves the width of the longer Chinese prefix, so both
     languages produce the same line box and their names align when centered. */
  assert.match(
    css,
    /\.hero-line__prefix \{[^}]*display: inline-block;[^}]*inline-size: 5em;[^}]*text-align: right;/,
    'the prefix must reserve one shared width and align its text to the right'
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

  /* Every cell carries the exact day and count so the styled tooltip can
     describe it on hover / touch; title stays as the no-JS fallback. */
  const details = [...grid.matchAll(
    /class="contrib-cell" data-level="(\d)" data-date="(\d{4}-\d{2}-\d{2})" data-count="(\d+)" title="([^"]+)"/g
  )].map((match) => ({
    level: Number(match[1]),
    date: match[2],
    count: Number(match[3]),
    title: match[4],
  }));
  assert.equal(details.length, window.length, 'each contribution cell needs its day and count');
  assert.deepEqual(
    details,
    window.map(([date, level, count]) => ({
      level,
      date,
      count,
      title: count ? `${date} · ${count} 次贡献` : `${date} · 无贡献`,
    })),
    'contribution cell tooltip data must match the snapshot'
  );

  const css = read('assets/css/style.css');
  assert.match(css, /\.contrib-graph \{[^}]*position: relative;/, 'tooltip positions against the graph');
  assert.match(
    css,
    /\.contrib-tooltip \{[^}]*position: absolute;[^}]*background: var\(--ink\);[^}]*color: var\(--bg\);/,
    'tooltip uses theme tokens'
  );
  assert.match(
    css,
    /@media \(forced-colors: active\) \{[\s\S]*?\.contrib-tooltip \{[^}]*background: Canvas;[^}]*color: CanvasText;/,
    'tooltip stays legible in forced colors'
  );

  const script = read('assets/js/site.js');
  assert.match(script, /function setupContributionTooltip\(/, 'drop-in tooltip enhancement');
  assert.match(script, /grid\.addEventListener\('pointerover'/, 'mouse hover shows the daily tooltip');
  assert.match(script, /grid\.addEventListener\('pointerdown'/, 'touch can reveal the daily tooltip');
  assert.match(script, /removeAttribute\('title'\)/, 'native titles are removed once the styled tooltip is active');
  assert.match(script, /syncTooltip\(\);/, 'redrawn cells keep the tooltip data in sync');
});

test('contribution snapshots serialize to a stable diff-friendly format', () => {
  const { formatSnapshot } = require('../scripts/contributions.cjs');
  const raw = read('assets/data/contributions.json');
  assert.equal(
    formatSnapshot(JSON.parse(raw)),
    raw,
    'the committed snapshot must be exactly what npm run contributions writes'
  );
});

test('deploy refreshes snapshots without committing back to the repo', () => {
  const workflow = read('.github/workflows/deploy.yml');
  assert.match(workflow, /schedule:\s*\n\s*- cron: '23 \*\/6 \* \* \*'/, 'expected a 6-hourly schedule');
  assert.match(
    workflow,
    /^permissions:\n\s{2}contents: read$/m,
    'the workflow only deploys; refreshed snapshots are never committed back'
  );
  assert.doesNotMatch(
    workflow,
    /\bgit (?:push|commit|add)\b|commit-contributions/,
    'deploy runs must not commit or push generated or refreshed content'
  );
  assert.doesNotMatch(
    workflow,
    /if: github\.event_name == 'schedule'/,
    'refresh must run for every deploy trigger, not only the schedule'
  );
  assert.match(
    workflow,
    /name: Refresh contributions\n\s+shell: bash[\s\S]*?if ! npm run contributions; then[\s\S]*?::warning[\s\S]*?fi/,
    'deploys refresh the contribution snapshot and warn instead of failing on fetch errors'
  );
  assert.match(
    workflow,
    /name: Refresh repositories\n\s+env:\n\s+GITHUB_TOKEN: \$\{\{ github\.token \}\}\n\s+shell: bash[\s\S]*?if ! npm run repos; then[\s\S]*?::warning[\s\S]*?fi/,
    'deploys refresh repository commit ids with the read-only runtime token and warn on fetch errors'
  );
  assert.match(
    workflow,
    /name: Sync content\n\s+run: npm run sync/,
    'deploys sync after refreshing so the homepage regions reflect fresh snapshots'
  );
  assert.match(
    workflow,
    /- name: Refresh contributions[\s\S]*?- name: Refresh repositories[\s\S]*?- name: Sync content[\s\S]*?- name: Build[\s\S]*?- name: Test[\s\S]*?- name: Verify generated content[\s\S]*?- uses: actions\/upload-pages-artifact/,
    'refresh must happen before build, test and sync verification, then upload the deploy artifact'
  );
  assert.match(
    read('scripts/repos.cjs'),
    /process\.env\.GITHUB_TOKEN[\s\S]*?Authorization: `Bearer \$\{token\}`/,
    'the repository fetcher must use the optional read-only token without persisting it'
  );
});

test('hero contribution card exposes an accessible refresh control', () => {
  const source = read('index.html');
  const aside = source.match(/<aside class="ui-card hero-aside"[\s\S]*?<\/aside>/)[0];

  const button = aside.match(/<button\b[^>]*data-contrib-refresh[^>]*>[\s\S]*?<\/button>/);
  assert.ok(button, 'the contribution card needs a refresh button');
  assert.match(button[0], /type="button"/);
  assert.match(button[0], /class="ui-icon-button contrib-refresh__button"/);
  assert.match(button[0], /aria-label="刷新 GitHub 贡献"/);
  assert.match(button[0], /title="刷新 GitHub 贡献"/);
  assert.match(button[0], /\bhidden\b/, 'the button starts hidden until JS attaches its handler');
  assert.match(
    button[0],
    /<svg class="ui-icon" aria-hidden="true"><use href="#icon-refresh"><\/use><\/svg>/,
    'the button needs the refresh icon from the page sprite'
  );

  assert.match(
    aside,
    /<span class="ui-card__note mono" lang="en" data-contrib-updated>updated \d{4}\.\d{2}\.\d{2}<\/span>/
  );
  assert.match(
    aside,
    /<p class="contrib-refresh__status" role="status" aria-live="polite" data-contrib-status><\/p>/,
    'refresh feedback needs a polite live region'
  );
  assert.match(aside, /data-contrib-months/, 'the redraw target for month labels is missing');
  assert.match(aside, /data-contrib-grid/, 'the redraw target for the calendar is missing');
  for (const stat of ['total', 'active', 'streak']) {
    assert.match(aside, new RegExp(`data-contrib-stat="${stat}"`), `missing redraw target ${stat}`);
  }
});

test('contribution refresh reads only same-origin resources', () => {
  const source = read('assets/js/site.js');

  assert.match(source, /function initContributionRefresh\(/);
  assert.match(source, /fetch\('\/__refresh',\s*\{\s*method: 'POST'/);
  assert.match(source, /fetch\(`assets\/data\/contributions\.json\?t=\$\{Date\.now\(\)\}`/);
  assert.match(
    source,
    /fetch\(`assets\/data\/repos\.json\?t=\$\{Date\.now\(\)\}`/,
    'the same refresh must re-read the repository snapshot for project cards'
  );
  assert.match(source, /cache: 'no-store'/);
  assert.match(
    source,
    /link\.className = 'project-commit';[\s\S]*?link\.href = `\$\{repoBaseUrl\(repo\.url\)\}\/commit\/\$\{repo\.commit\}`;[\s\S]*?link\.target = '_blank';[\s\S]*?link\.rel = 'noopener noreferrer';/,
    'project commit ids must redraw as safe new-window links'
  );
  assert.match(
    source,
    /const REPO_ORIGIN = 'https:' \+ '\/\/github\.com\/ziangdotz\/';/,
    'commit links must be assembled without URL literals'
  );
  assert.match(
    source,
    /async function applySnapshots\(\) \{\s*const \[data, repositories\] = await Promise\.all\(\[loadSnapshot\(\), loadRepositories\(\)\]\);\s*render\(data\);\s*renderProjects\(repositories\);/,
    'contributions and project cards must refresh together'
  );
  assert.match(
    source,
    /\['127\.0\.0\.1', 'localhost', '::1', '\[::1\]'\]\.includes\(location\.hostname\)/,
    'local detection must use a loopback hostname allowlist, not a URL literal'
  );
  assert.doesNotMatch(
    source,
    /https?:\/\//,
    'site.js must not carry URL literals; the browser never asks GitHub for anything'
  );

  /* Refreshing turns the `updated` note itself into the state line: it flips to
     `updating…` while the request runs, then to `updated YYYY.MM.DD HH:MM:SS`
     built from the local clock, and the separate status line stays for errors
     and the online hint. */
  assert.doesNotMatch(source, /已刷新：/, 'the status line must not repeat the date');
  assert.match(
    source,
    /function setNote\(text, state\) \{\s*updated\.textContent = text;\s*if \(state\) updated\.dataset\.state = state;\s*else delete updated\.dataset\.state;/,
    'the updated note needs its own state setter'
  );
  assert.match(
    source,
    /function stamp\(date\) \{[\s\S]*?padStart\(2, '0'\)[\s\S]*?getFullYear\(\)[\s\S]*?getMonth\(\) \+ 1[\s\S]*?getDate\(\)[\s\S]*?getHours\(\)[\s\S]*?getMinutes\(\)[\s\S]*?getSeconds\(\)/,
    'the timestamp must be formatted locally down to the second'
  );
  assert.match(
    source,
    /setNote\('updating…', 'updating'\);/,
    'the note should show the updating state before the request starts'
  );
  assert.match(
    source,
    /const data = await applySnapshots\(\);\s*setNote\(`updated \$\{stamp\(new Date\(\)\)\}`, 'updated'\);\s*\} else \{/,
    'a local refresh should stamp the note when it finishes'
  );
  assert.match(
    source,
    /setNote\(`updated \$\{data\.fetched\.replaceAll\('-', '\.'\)\}`, 'updated'\);/,
    'the online branch keeps the deployed snapshot date'
  );
  assert.match(
    source,
    /setNote\(idleNote\);/,
    'a failed refresh must restore the previous note'
  );
});

test('local preview server guards the refresh endpoint', async () => {
  const http = require('node:http');
  const { HOST, REFRESH_PATH, STEPS, createServer } = require('../scripts/serve.cjs');
  assert.equal(HOST, '127.0.0.1', 'the preview server binds loopback only');
  assert.equal(REFRESH_PATH, '/__refresh');
  assert.deepEqual(
    STEPS.map(([name, file]) => `${name}:${file}`),
    ['contributions:contributions.cjs', 'repos:repos.cjs', 'sync:sync.cjs', 'build:build.cjs'],
    'refresh must run contributions → repos → sync → build in order'
  );
  assert.match(read('scripts/serve.cjs'), /server\.listen\(port, HOST,/);
  assert.equal(JSON.parse(read('package.json')).scripts.serve, 'node scripts/serve.cjs');

  let calls = 0;
  let mode = 'ok';
  let pending = null;
  let onStart = null;

  const server = createServer({
    refresh: () => {
      calls += 1;
      if (pending) {
        const gate = new Promise((resolve) => {
          pending.resolve = resolve;
        });
        if (onStart) {
          onStart();
          onStart = null;
        }
        return gate;
      }
      if (mode === 'fail') {
        return Promise.resolve({ ok: false, step: 'contributions', error: 'fetch failed', steps: [] });
      }
      if (mode === 'throw') return Promise.reject(new Error('kaput'));
      return Promise.resolve({ ok: true, steps: [] });
    },
  });

  await new Promise((resolve) => server.listen(0, HOST, resolve));
  const { port, address } = server.address();
  assert.equal(address, '127.0.0.1');

  const request = (method, path, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        { host: HOST, port, method, path, headers, agent: false },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            body += chunk;
          });
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        }
      );
      req.on('error', reject);
      req.end();
    });

  try {
    const get = await request('GET', REFRESH_PATH);
    assert.equal(get.status, 405);
    assert.equal(get.headers.allow, 'POST');
    assert.equal(calls, 0);

    const crossOrigin = await request('POST', REFRESH_PATH, { Origin: 'https://evil.example' });
    assert.equal(crossOrigin.status, 403);

    const rebinding = await request('POST', REFRESH_PATH, {
      Host: 'evil.example',
      Origin: 'http://evil.example',
    });
    assert.equal(rebinding.status, 403, 'a non-loopback Host header must be refused');

    const crossSite = await request('POST', REFRESH_PATH, { 'Sec-Fetch-Site': 'cross-site' });
    assert.equal(crossSite.status, 403);
    assert.equal(calls, 0, 'refused requests must never start a refresh');

    const ok = await request('POST', REFRESH_PATH, {
      Origin: `http://${HOST}:${port}`,
      'Sec-Fetch-Site': 'same-origin',
    });
    assert.equal(ok.status, 200);
    assert.deepEqual(JSON.parse(ok.body), { ok: true, steps: [] });
    assert.equal(calls, 1);

    mode = 'fail';
    const failed = await request('POST', REFRESH_PATH, { Origin: `http://${HOST}:${port}` });
    assert.equal(failed.status, 502);
    assert.equal(JSON.parse(failed.body).ok, false);
    assert.equal(JSON.parse(failed.body).step, 'contributions');

    mode = 'throw';
    const thrown = await request('POST', REFRESH_PATH, { Origin: `http://${HOST}:${port}` });
    assert.equal(thrown.status, 500);

    mode = 'ok';
    pending = {};
    const started = new Promise((resolve) => {
      onStart = resolve;
    });
    const first = request('POST', REFRESH_PATH, { Origin: `http://${HOST}:${port}` });
    await started;
    const second = await request('POST', REFRESH_PATH, { Origin: `http://${HOST}:${port}` });
    assert.equal(second.status, 409, 'a second refresh while one is running must be refused');
    pending.resolve({ ok: true, steps: [] });
    pending = null;
    assert.equal((await first).status, 200);

    const home = await request('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.headers['content-type'], /^text\/html/);
    assert.match(home.body, /<!doctype html>/i);

    const head = await request('HEAD', '/index.html');
    assert.equal(head.status, 200);
    assert.equal(head.body, '');

    const redirect = await request('GET', '/pages');
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.location, '/pages/');

    for (const path of ['/.git/config', '/.env', '/node_modules/pkg/index.js']) {
      assert.equal((await request('GET', path)).status, 404, `${path} should be hidden`);
    }
    for (const path of ['/..%2fpackage.json', '/%5c..%5cpackage.json']) {
      assert.equal((await request('GET', path)).status, 403, `${path} should be refused`);
    }
    assert.equal((await request('GET', '/this/does/not/exist')).status, 404);
  } finally {
    if (pending) pending.resolve({ ok: true, steps: [] });
    await new Promise((resolve) => server.close(resolve));
  }
});

test('snapshot fetches honour explicit and system proxy settings', () => {
  const { resolveProxy, parseWindowsProxy, parseMacProxy } = require('../scripts/lib/http.cjs');

  assert.equal(parseWindowsProxy('127.0.0.1:7890'), 'http://127.0.0.1:7890');
  assert.equal(parseWindowsProxy('http=127.0.0.1:7891;https=127.0.0.1:7892'), 'http://127.0.0.1:7892');
  assert.equal(parseWindowsProxy(''), '');
  assert.equal(
    parseMacProxy(
      'HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 7890\n' +
        'HTTPSEnable : 1\nHTTPSProxy : 127.0.0.1\nHTTPSPort : 7890'
    ),
    'http://127.0.0.1:7890'
  );
  assert.equal(parseMacProxy('HTTPSEnable : 0\nHTTPSProxy : 127.0.0.1\nHTTPSPort : 7890'), '');
  assert.equal(
    resolveProxy({ HTTPS_PROXY: 'http://10.0.0.1:8888' }, 'win32'),
    'http://10.0.0.1:8888',
    'an explicit HTTPS_PROXY must win over the system proxy'
  );
  assert.equal(resolveProxy({ all_proxy: 'http://10.0.0.1:8889' }, 'win32'), 'http://10.0.0.1:8889');
  assert.equal(resolveProxy({}, 'linux'), '', 'platforms without a system proxy reader stay direct');

  /* Both snapshot scripts share the proxy-aware client instead of a private copy. */
  for (const file of ['scripts/contributions.cjs', 'scripts/repos.cjs']) {
    const source = read(file);
    assert.match(source, /require\('\.\/lib\/http\.cjs'\)/, `${file} should use the shared HTTP client`);
    assert.doesNotMatch(source, /class TunnelAgent|process\.env\.HTTPS_PROXY/, `${file} duplicates proxy code`);
  }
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
  const {
    listExplore,
    parseExploreSource,
    exploreHref,
  } = require(join(root, 'scripts/lib/articles.cjs'));
  const expected = listExplore()
    .slice(0, 5)
    .map((item) => `explore-${item.slug}`);
  assert.deepEqual(targets, expected, 'the accordion must list the homepage explore previews in order');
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
    assert.match(
      card,
      /class="explore-item__art"[\s\S]*?<svg viewBox="0 0 640 460" preserveAspectRatio="xMinYMid slice"[\s\S]*?<(?:rect|line|path)/,
      `${target}: needs its website/tool line art, cropped to the left edge`
    );
    assert.match(
      card,
      /class="explore-item__preview" data-explore-preview="mock" aria-hidden="true">\s*<svg viewBox="0 0 640 460"/,
      `${target}: expanded state needs its simulated page preview`
    );
    assert.doesNotMatch(
      card,
      /class="explore-item__cue"/,
      `${target}: collapsed cards no longer need a chevron at the foot`
    );
    assert.doesNotMatch(
      card,
      /<\/svg>\s*>\s*<span class="visually-hidden">/,
      `${target}: the open link arrow must not add a literal > after the icon`
    );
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
    assert.match(
      card,
      /class="explore-item__head"[\s\S]*?target="_blank"[\s\S]*?rel="noopener noreferrer"/,
      `${target}: the head must open its item in a new tab`
    );
    assert.match(
      card,
      /class="ui-text-link explore-item__open"[\s\S]*?target="_blank"[\s\S]*?rel="noopener noreferrer"/,
      `${target}: the footer link must open its item in a new tab`
    );
    assert.equal(
      (card.match(/<span class="visually-hidden">（新窗口打开）<\/span>/g) || []).length,
      2,
      `${target}: both links need the new-tab hint`
    );
    assert.doesNotMatch(
      card,
      /explore-item__summary|explore-item__kicker|explore-item__outline/,
      `${target}: no descriptive copy belongs in the explore card`
    );
  }

  /* An explore item can opt into an external destination from page.html front
     matter; invalid / unsafe schemes fail sync instead of shipping. */
  const externalSource = `---
title: 外部示例
summary: 外部链接示例摘要。
date: 2026-12-01
updated: 2026-12-02
kicker: Explore / external
tag: 外部
link: https://example.com/notes
---
<div class="prose"><p>本地说明。</p></div>
`;
  const external = parseExploreSource('外部示例', 'synthetic/page.html', externalSource);
  assert.equal(external.externalLink, 'https://example.com/notes');
  assert.equal(exploreHref(external), 'https://example.com/notes');
  assert.match(external.href, /^\/pages\/explore%26experiments\/.+\/$/, 'external items keep their local page');
  assert.throws(
    () =>
      parseExploreSource(
        '外部示例',
        'synthetic/page.html',
        externalSource.replace('https://example.com/notes', 'javascript:alert(1)')
      ),
    /http or https/,
    'unsafe link schemes must be rejected'
  );
  assert.throws(
    () =>
      parseExploreSource(
        '外部示例',
        'synthetic/page.html',
        externalSource.replace('https://example.com/notes', '/relative')
      ),
    /absolute http\(s\) URL/,
    'relative link targets must be rejected'
  );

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
  assert.doesNotMatch(
    source,
    /class="explore-(?:list|preview|panel)\b/,
    'old explore layout removed'
  );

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
    'the line art must give up its space when the card opens'
  );
  assert.match(
    css,
    /\.explore-item__preview \{[^}]*flex: 1 1 0;[^}]*min-height: 0;[^}]*opacity: 0;/,
    'the page preview fills the remaining card height and starts hidden'
  );
  assert.match(
    css,
    /\.explore-item\.is-active \.explore-item__preview \{[^}]*opacity: 1;[^}]*transform: none;/,
    'the page preview replaces the line art when the card opens'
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
  assert.match(
    css,
    /\.explore-item__art svg \*,\n\s*\.explore-item__preview svg \*,\n\s*\.archive-list--explore \.post-item__cover svg \* \{[^}]*vector-effect: non-scaling-stroke;/,
    'rail, preview and archive cover share one on-screen line weight'
  );
  assert.match(
    css,
    /@media \(max-width: 960px\)[\s\S]*?\.explore-item__preview \{[^}]*aspect-ratio: 640 \/ 460;/,
    'stacked previews keep the 640:460 preview ratio'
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
  /* Every explore item opens in a new tab on click, while hover / keyboard
     focus still only previews the card. The head is a native target="_blank"
     anchor; the rest of the card calls window.open with the same target. */
  assert.match(js, /window\.open\(head\.href, '_blank', 'noopener,noreferrer'\)/);
  assert.match(js, /event\.target\.closest\('a'\)/, 'nested links keep native behaviour');
  assert.doesNotMatch(js, /head\.addEventListener\('click'/, 'the head click must stay native');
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

test('the theme toggle stays frameless on hover', () => {
  const css = read('assets/css/style.css');

  /* The header control is a bare glyph: hovering may tint the background but
     must not draw a rectangular border around it. */
  assert.match(
    css,
    /\.theme-toggle:hover \{[^}]*border-color: transparent;/,
    'the theme toggle must not show a border on hover'
  );
  assert.doesNotMatch(
    css,
    /\.theme-toggle[^{]*\{[^}]*border-color: var\(--border/,
    'the theme toggle must keep its border transparent'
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
    assert.ok(isListed(page), `${page} is missing from sitemap.xml`);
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
    if (['writing.html', 'explore.html', 'projects.html'].includes(page)) {
      assert.equal(data['@type'], 'CollectionPage', `${page}: archive pages list a collection`);
      assert.equal(data.mainEntity['@type'], 'ItemList', `${page}: archive needs an item list`);
      assert.equal(data.mainEntity.numberOfItems, data.mainEntity.itemListElement.length);
    } else {
      assert.ok(data['@type'] === 'Person' || data['@type'] === 'BlogPosting', page);
    }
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

test('sitemap lastmod follows article, explore and archive metadata', () => {
  const { listArticles, listExplore } = require(join(root, 'scripts/lib/articles.cjs'));
  const articleList = listArticles();
  const exploreList = listExplore();
  const snapshot = JSON.parse(read('assets/data/repos.json'));
  const latest = (items) =>
    items
      .map((item) => item.updated)
      .sort()
      .at(-1);
  /* Keyed by the generated page, which is what the sitemap lists. */
  const articles = new Map(
    [...articleList, ...exploreList].map((article) => [
      article.file.replace(/(?:正文\.md|page\.html)$/, 'index.html'),
      article,
    ])
  );
  const archives = new Map([
    ['writing.html', latest(articleList)],
    ['explore.html', latest(exploreList)],
    ['projects.html', snapshot.fetched],
  ]);
  const sitemap = read('sitemap.xml');
  const entries = [
    ...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g),
  ];
  assert.ok(entries.length >= 1, 'sitemap entries must declare lastmod');

  for (const [loc, archiveLastmod] of archives) {
    assert.ok(
      entries.some(
        ([, rawLocation, lastmod]) => rawLocation.endsWith(`/${loc}`) && lastmod === archiveLastmod
      ),
      `${loc}: archive entry must carry its latest metadata date`
    );
  }

  for (const [, rawLocation, lastmod] of entries) {
    assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/, `${rawLocation}: malformed lastmod ${lastmod}`);
    const url = new URL(rawLocation.replace(/&amp;/g, '&'));
    let file =
      url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (file.endsWith('/')) file += 'index.html';
    if (file === 'index.html') continue;
    if (archives.has(file)) {
      assert.equal(lastmod, archives.get(file), `${rawLocation}: archive lastmod drifted`);
      continue;
    }
    const article = articles.get(file);
    assert.ok(article, `${rawLocation}: sitemap entry has no article metadata`);
    assert.equal(lastmod, article.updated, `${rawLocation}: lastmod drifted from metadata`);
  }
});

test('content sources are templates, not pages', () => {
  /* Articles are authored as Markdown with front matter; explore pages are an
     authored document body. Neither carries the generated document shell. */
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
  assert.doesNotMatch(explore, /<!doctype html>/i, 'an explore body has no doctype');
  assert.doesNotMatch(
    explore,
    /class="site-header"|class="ui-container site-footer"/,
    'the explore body defines its own layout, not injected site chrome'
  );
  assert.match(explore, /<h1>\{\{title\}\}<\/h1>/, 'explore template owns its heading');

  /* Every generated page keeps the same theme bootstrap. Shared pages also
     match the homepage chrome; explore detail pages deliberately omit it and
     keep only the generated head around their authored body. */
  const reference = read('index.html');
  const boot = (source) => {
    const match = source.match(/<script data-theme-bootstrap>([\s\S]*?)<\/script>/);
    assert.ok(match, 'missing inline theme bootstrap');
    return match[1].replace(/\s+/g, ' ').trim();
  };
  const { listArticles, listExplore: listExploreItems } = require(
    join(root, 'scripts/lib/articles.cjs')
  );
  const articlePages = listArticles().map((item) => item.file.replace(/正文\.md$/, 'index.html'));
  const explorePages = listExploreItems().map((item) =>
    item.file.replace(/page\.html$/, 'index.html')
  );

  for (const page of [...articlePages, ...explorePages]) {
    const source = read(page);
    assert.equal(boot(source), boot(reference), `${page}: theme bootstrap drifted`);
  }
  for (const page of articlePages) {
    const source = read(page);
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
  for (const page of explorePages) {
    const source = read(page);
    assert.doesNotMatch(
      source,
      /class="site-header"|class="ui-container site-footer"/,
      `${page}: explore pages must not carry shared site chrome`
    );
    assert.match(source, /<main id="content"/, `${page}: explore body structure is missing`);
    assert.match(source, /<h1>/, `${page}: explore source should own its heading`);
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
    /* A short page has no TOC; once there are enough headings, it must list
       every one in order. */
    assert.deepEqual(
      tocIds,
      headingIds.length >= 3 ? headingIds : [],
      `${article.title}: TOC must follow the headings`
    );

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
    /* Outbound anchors may point to authored external links, but only as a
       real new-tab link with opener protection. Runtime resources and inline
       URLs stay limited to the local/known origins. */
    for (const match of source.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>/g)) {
      const tag = match[0];
      assert.match(tag, /\btarget="_blank"/, `${file}: external links must open in a new tab`);
      const rel = tag.match(/\brel="([^"]*)"/);
      assert.ok(rel, `${file}: external links need rel`);
      assert.match(rel[1], /\bnoopener\b/, `${file}: external links need noopener`);
      assert.match(rel[1], /\bnoreferrer\b/, `${file}: external links need noreferrer`);
    }

    const withoutAnchors = source.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, '');
    for (const match of withoutAnchors.matchAll(/https?:\/\/([^/\s"'<>)]+)/g)) {
      const host = match[1].toLowerCase();
      assert.ok(
        allowed.has(host),
        `${file}: unexpected external origin ${host} (no third-party runtime requests)`
      );
    }
    /* These files ship to the browser: no third-party <script>, <img>, <link>
       or iframe targets. */
    for (const match of source.matchAll(
      /<(?:script|img|iframe|link)\b[^>]*\b(?:src|href)="(https?:\/\/[^"]+)"/g
    )) {
      const host = new URL(match[1]).host.toLowerCase();
      assert.ok(
        host === 'ziangdotz.github.io' || host === 'github.com',
        `${file}: runtime asset points at a third-party origin (${host})`
      );
    }
  }
});

test('documentation links, metadata and governance files stay consistent', () => {
  const markdown = ['README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'CHANGELOG.md'];
  const collect = (directory) => {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) collect(path);
      else if (entry.name.endsWith('.md')) markdown.push(path);
    }
  };
  collect('docs');

  const pkg = JSON.parse(read('package.json'));
  const anchorFor = (text, seen) => {
    const base = text
      .trim()
      .toLowerCase()
      .replace(/[`*_~]/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-');
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count ? `${base}-${count}` : base;
  };
  const anchorsOf = (file) => {
    const seen = new Map();
    const anchors = new Set();
    const source = read(file).replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
    for (const line of source.split('\n')) {
      const heading = line.match(/^#{1,6}\s+(.+?)\s*$/);
      if (heading) anchors.add(anchorFor(heading[1], seen));
    }
    return anchors;
  };
  const anchorCache = new Map();
  const anchorsFor = (file) => {
    if (!anchorCache.has(file)) anchorCache.set(file, anchorsOf(file));
    return anchorCache.get(file);
  };

  for (const file of markdown) {
    const source = read(file);
    assert.doesNotMatch(source, /[ \t]+$/m, `${file}: trailing whitespace fails git diff --check`);

    const unfenced = source.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
    const h1Count = unfenced.split('\n').filter((line) => /^# /.test(line)).length;
    assert.equal(h1Count, 1, `${file}: needs exactly one H1`);

    const prose = unfenced.replace(/`[^`\n]*`/g, '');
    for (const match of prose.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1];
      if (/^(?:https?:|mailto:)/.test(target)) continue;
      const hashIndex = target.indexOf('#');
      const pathOnly = hashIndex === -1 ? target : target.slice(0, hashIndex);
      const fragment = hashIndex === -1 ? '' : decodeURIComponent(target.slice(hashIndex + 1));
      let resolvedFile = file;
      if (pathOnly) {
        const resolved = resolve(root, dirname(file), decodeURIComponent(pathOnly));
        assert.ok(existsSync(resolved), `${file}: broken documentation link ${target}`);
        resolvedFile = relative(root, resolved).replace(/\\/g, '/');
      }
      if (fragment && resolvedFile.endsWith('.md')) {
        assert.ok(
          anchorsFor(resolvedFile).has(fragment),
          `${file}: broken documentation anchor ${target}`
        );
      }
    }

    for (const match of source.matchAll(/\bnpm run ([a-z0-9:-]+)/g)) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(pkg.scripts, match[1]),
        `${file}: references missing npm script ${match[1]}`
      );
    }
  }

  const formal = markdown.filter(
    (file) =>
      file.startsWith('docs/') &&
      (!file.startsWith('docs/decisions/') || file === 'docs/decisions/README.md')
  );
  for (const file of formal) {
    const source = read(file);
    const header = source.split(/\n## /)[0];
    assert.match(
      header,
      /^> 文档类型：.+ · 读者：.+ · 状态：(?:生效中|草案|已废弃)\s*$/m,
      `${file}: missing document type, audience or status metadata`
    );
    assert.match(header, /^> 事实来源：.+$/m, `${file}: missing source-of-truth metadata`);
    if (source.split('\n').length > 200) {
      assert.match(source, /^## 目录\s*$/m, `${file}: long documents need a TOC`);
    }
  }

  for (const file of markdown.filter((entry) => /^docs\/decisions\/\d{4}-.+\.md$/.test(entry))) {
    const source = read(file);
    assert.match(
      source,
      /^- 状态：(?:提议中|已采纳|已取代|已废弃)(?:（[^）]*）)?\s*$/m,
      `${file}: ADR needs a valid status`
    );
    assert.match(source, /^- 日期：\d{4}-\d{2}-\d{2}\s*$/m, `${file}: ADR needs a date`);
  }

  const docsIndex = read('docs/README.md');
  for (const file of formal) {
    if (file === 'docs/README.md') continue;
    const relative = file.slice('docs/'.length);
    assert.ok(docsIndex.includes(`](${relative})`), `${file}: missing from docs/README.md map`);
  }

  for (const file of [
    'CONTRIBUTING.md',
    'CODE_OF_CONDUCT.md',
    'SECURITY.md',
    'CHANGELOG.md',
    '.github/CODEOWNERS',
    '.github/dependabot.yml',
    '.github/pull_request_template.md',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.github/ISSUE_TEMPLATE/config.yml',
  ]) {
    assert.ok(existsSync(join(root, file)), `missing repository governance file ${file}`);
  }
  assert.equal(pkg.private, true, 'package.json stays private');
  assert.equal(pkg.license, 'UNLICENSED', 'unlicensed repository must declare UNLICENSED');
  assert.match(
    read('CHANGELOG.md'),
    /^## \[Unreleased\]\s*$/m,
    'CHANGELOG.md must keep an Unreleased section for pending changes'
  );
});
