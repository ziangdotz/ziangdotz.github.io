#!/usr/bin/env node
/**
 * Regenerate every surface derived from the article metadata.
 *
 *   node scripts/sync.cjs           # write changes
 *   node scripts/sync.cjs --check   # exit 1 when anything is out of sync
 *
 * Writes:
 *   - index.html .post-list cards and explore list / preview panels
 *   - sitemap.xml (pages + lastmod)
 *   - feed.xml (Atom)
 *   - each article's head metadata, JSON-LD, article header, TOC, heading ids
 *   - each explore page's head metadata, JSON-LD and header
 *
 * The generated files are committed, so deployment stays a plain file copy.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  root,
  SITE,
  SITE_NAME,
  OG_IMAGE,
  OG_IMAGE_ALT,
  SITE_UPDATED,
  read,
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
} = require('./lib/articles.cjs');

const check = process.argv.includes('--check');
const articles = listArticles();
const explore = listExplore();
const planned = new Map();

function plan(file, content) {
  planned.set(file, content);
}

/* ------------------------------------------------------------------ index */

function renderPostCard(article, indent) {
  const pad = indent;
  return [
    `${pad}<article class="post-item">`,
    `${pad}  <a class="post-item__link" href="${article.path.slice(1)}">`,
    `${pad}    <p class="ui-label">${escapeHtml(article.category)}</p>`,
    `${pad}    <h3>${escapeHtml(article.title)}</h3>`,
    `${pad}    <p class="post-item__excerpt">`,
    `${pad}      ${escapeHtml(article.summary)}`,
    `${pad}    </p>`,
    `${pad}    <p class="post-item__meta">${monthLabel(article.date)} · 约 ${article.minutes} 分钟</p>`,
    `${pad}  </a>`,
    `${pad}</article>`,
  ].join('\n');
}

function exploreAnchor(item) {
  return `explore-${item.slug}`;
}

function renderExploreItem(item, index, indent) {
  const pad = indent;
  const anchor = exploreAnchor(item);
  const selected = index === 0;
  return [
    `${pad}<a`,
    `${pad}  class="explore-item${selected ? ' is-active' : ''}"`,
    `${pad}  id="${anchor}-tab"`,
    `${pad}  href="${item.path.slice(1)}"`,
    `${pad}  role="tab"`,
    `${pad}  aria-controls="${anchor}-panel"`,
    `${pad}  aria-selected="${selected}"`,
    `${pad}  data-explore-target="${anchor}"`,
    `${pad}>`,
    `${pad}  <span class="ui-label">${escapeHtml(item.tag || item.kicker)}</span>`,
    `${pad}  <span class="explore-item__title">${escapeHtml(item.title)}</span>`,
    `${pad}  <span class="explore-item__meta">${monthLabel(item.updated)}</span>`,
    `${pad}</a>`,
  ].join('\n');
}

function renderExplorePanel(item, index, indent) {
  const pad = indent;
  const anchor = exploreAnchor(item);
  const selected = index === 0;
  const headings = extractExploreHeadings(read(item.file));
  return [
    `${pad}<article`,
    `${pad}  class="ui-card explore-panel"`,
    `${pad}  id="${anchor}-panel"`,
    `${pad}  role="tabpanel"`,
    `${pad}  aria-labelledby="${anchor}-tab"`,
    `${pad}  data-explore-panel="${anchor}"${selected ? '' : ' hidden'}`,
    `${pad}>`,
    `${pad}  <p class="ui-kicker" lang="en">${escapeHtml(item.kicker)}</p>`,
    `${pad}  <h3>${escapeHtml(item.title)}</h3>`,
    `${pad}  <p class="explore-panel__summary">${escapeHtml(item.summary)}</p>`,
    ...(headings.length
      ? [
          `${pad}  <ul class="explore-panel__outline">`,
          ...headings.map(
            (heading) => `${pad}    <li>${escapeHtml(heading)}</li>`
          ),
          `${pad}  </ul>`,
        ]
      : []),
    `${pad}  <div class="ui-card__footer explore-panel__footer">`,
    `${pad}    <span class="explore-panel__meta">${monthLabel(item.updated)} · 预览</span>`,
    `${pad}    <a class="ui-text-link" href="${item.path.slice(1)}"`,
    `${pad}      >进入探索页面<svg class="ui-icon ui-icon--sm" aria-hidden="true">`,
    `${pad}        <use href="#icon-arrow-right"></use></svg`,
    `${pad}    ></a>`,
    `${pad}  </div>`,
    `${pad}</article>`,
  ].join('\n');
}

{
  let source = read('index.html');
  source = replaceRegion(
    source,
    'posts',
    (indent) => articles.map((article) => renderPostCard(article, indent)).join('\n\n'),
    'index.html'
  );
  source = replaceRegion(
    source,
    'explore',
    (indent) => explore.map((item, index) => renderExploreItem(item, index, indent)).join('\n'),
    'index.html'
  );
  source = replaceRegion(
    source,
    'explore-preview',
    (indent) => explore.map((item, index) => renderExplorePanel(item, index, indent)).join('\n'),
    'index.html'
  );
  plan('index.html', source);
}

/* --------------------------------------------------------------- articles */

function renderHeadMeta(article, indent) {
  const pad = indent;
  const title = `${article.title} · ${SITE_NAME}`;
  const lines = [
    `${pad}<title>${escapeHtml(title)}</title>`,
    `${pad}<meta name="description" content="${escapeHtml(article.summary)}" />`,
    `${pad}<meta name="author" content="${SITE_NAME}" />`,
    `${pad}<link rel="canonical" href="${article.url}" />`,
    `${pad}<meta name="robots" content="index, follow" />`,
    '',
    `${pad}<meta property="og:type" content="article" />`,
    `${pad}<meta property="og:site_name" content="${SITE_NAME}" />`,
    `${pad}<meta property="og:locale" content="zh_CN" />`,
    `${pad}<meta property="og:title" content="${escapeHtml(article.title)}" />`,
    `${pad}<meta property="og:description" content="${escapeHtml(article.summary)}" />`,
    `${pad}<meta property="og:url" content="${article.url}" />`,
    `${pad}<meta property="og:image" content="${OG_IMAGE}" />`,
    `${pad}<meta property="og:image:width" content="1200" />`,
    `${pad}<meta property="og:image:height" content="630" />`,
    `${pad}<meta property="og:image:alt" content="${OG_IMAGE_ALT}" />`,
    `${pad}<meta property="article:published_time" content="${article.date}" />`,
    `${pad}<meta property="article:modified_time" content="${article.updated}" />`,
    `${pad}<meta property="article:author" content="${SITE_NAME}" />`,
    `${pad}<meta property="article:section" content="${escapeHtml(article.category)}" />`,
    ...article.tags.map(
      (tag) => `${pad}<meta property="article:tag" content="${escapeHtml(tag)}" />`
    ),
    `${pad}<meta name="twitter:card" content="summary_large_image" />`,
    `${pad}<meta name="twitter:title" content="${escapeHtml(article.title)}" />`,
    `${pad}<meta name="twitter:description" content="${escapeHtml(article.summary)}" />`,
    `${pad}<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `${pad}<meta name="twitter:image:alt" content="${OG_IMAGE_ALT}" />`,
  ];
  return lines.join('\n');
}

function renderJsonLd(article, indent) {
  const pad = indent;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.summary,
    datePublished: article.date,
    dateModified: article.updated,
    inLanguage: 'zh-CN',
    keywords: article.tags.join(', '),
    articleSection: article.category,
    image: OG_IMAGE,
    url: article.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': article.url },
    author: { '@type': 'Person', name: SITE_NAME, url: `${SITE}/` },
    publisher: {
      '@type': 'Person',
      name: SITE_NAME,
      url: `${SITE}/`,
      logo: { '@type': 'ImageObject', url: `${SITE}/assets/img/icon-512.png` },
    },
  };
  const json = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `${pad}  ${line}`)
    .join('\n');
  return `${pad}<script type="application/ld+json">\n${json}\n${pad}</script>`;
}

function renderArticleHeader(article, indent) {
  const pad = indent;
  return [
    `${pad}<p class="ui-kicker" lang="en">${escapeHtml(article.kicker)}</p>`,
    `${pad}<h1>${escapeHtml(article.title)}</h1>`,
    `${pad}<p class="article-lede">`,
    `${pad}  ${escapeHtml(article.summary)}`,
    `${pad}</p>`,
    `${pad}<dl class="article-meta">`,
    `${pad}  <div><dt>发布</dt><dd>${dottedDate(article.date)}</dd></div>`,
    ...(article.updated !== article.date
      ? [`${pad}  <div><dt>更新</dt><dd>${dottedDate(article.updated)}</dd></div>`]
      : []),
    `${pad}  <div><dt>篇幅</dt><dd>约 ${article.minutes} 分钟</dd></div>`,
    `${pad}  <div><dt>标签</dt><dd>${article.tags.map(escapeHtml).join(' / ')}</dd></div>`,
    `${pad}</dl>`,
  ].join('\n');
}

function extractHeadings(source) {
  const prose = source.match(/<div class="prose">([\s\S]*?)<\/div>\s*<footer class="article-footer">/);
  if (!prose) return [];
  const headings = [];
  for (const match of prose[1].matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)) {
    const text = headingText(match[1]);
    headings.push({ id: headingId(text), text });
  }
  return headings;
}

function extractExploreHeadings(source) {
  const prose = source.match(/<div class="prose">([\s\S]*?)<\/div>\s*<footer class="article-footer">/);
  if (!prose) return [];
  return [...prose[1].matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((match) =>
    headingText(match[1])
  );
}

function renderToc(headings, indent) {
  if (headings.length < 3) return '';
  const pad = indent;
  return [
    `${pad}<nav class="article-toc" aria-labelledby="toc-title">`,
    `${pad}  <p class="ui-label" id="toc-title">目录</p>`,
    `${pad}  <ol>`,
    ...headings.map(
      (heading) =>
        `${pad}    <li><a href="#${heading.id}">${escapeHtml(heading.text)}</a></li>`
    ),
    `${pad}  </ol>`,
    `${pad}</nav>`,
  ].join('\n');
}

for (const article of articles) {
  let source = read(article.file);

  /* Give every prose h2 a stable id before reading the outline. */
  source = source.replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g, (_, inner) => {
    return `<h2 id="${headingId(inner)}">${inner.trim()}</h2>`;
  });

  source = replaceRegion(
    source,
    'meta',
    (indent) => renderHeadMeta(article, indent),
    article.file
  );
  source = replaceRegion(
    source,
    'jsonld',
    (indent) => renderJsonLd(article, indent),
    article.file
  );
  source = replaceRegion(
    source,
    'header',
    (indent) => renderArticleHeader(article, indent),
    article.file
  );
  source = replaceRegion(
    source,
    'toc',
    (indent) => renderToc(extractHeadings(source), indent),
    article.file
  );

  source = source.replace(
    /<span data-article-date>[^<]*<\/span>/,
    `<span data-article-date>写于 ${chineseMonth(article.date)}</span>`
  );

  plan(article.file, source);
}

/* ---------------------------------------------------------------- explore */

function renderExploreHeadMeta(item, indent) {
  const pad = indent;
  const title = `${item.title} · ${SITE_NAME}`;
  return [
    `${pad}<title>${escapeHtml(title)}</title>`,
    `${pad}<meta name="description" content="${escapeHtml(item.summary)}" />`,
    `${pad}<meta name="author" content="${SITE_NAME}" />`,
    `${pad}<link rel="canonical" href="${item.url}" />`,
    `${pad}<meta name="robots" content="index, follow" />`,
    '',
    `${pad}<meta property="og:type" content="article" />`,
    `${pad}<meta property="og:site_name" content="${SITE_NAME}" />`,
    `${pad}<meta property="og:locale" content="zh_CN" />`,
    `${pad}<meta property="og:title" content="${escapeHtml(item.title)}" />`,
    `${pad}<meta property="og:description" content="${escapeHtml(item.summary)}" />`,
    `${pad}<meta property="og:url" content="${item.url}" />`,
    `${pad}<meta property="og:image" content="${OG_IMAGE}" />`,
    `${pad}<meta property="og:image:width" content="1200" />`,
    `${pad}<meta property="og:image:height" content="630" />`,
    `${pad}<meta property="og:image:alt" content="${OG_IMAGE_ALT}" />`,
    `${pad}<meta property="article:published_time" content="${item.date}" />`,
    `${pad}<meta property="article:modified_time" content="${item.updated}" />`,
    `${pad}<meta property="article:author" content="${SITE_NAME}" />`,
    `${pad}<meta name="twitter:card" content="summary_large_image" />`,
    `${pad}<meta name="twitter:title" content="${escapeHtml(item.title)}" />`,
    `${pad}<meta name="twitter:description" content="${escapeHtml(item.summary)}" />`,
    `${pad}<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `${pad}<meta name="twitter:image:alt" content="${OG_IMAGE_ALT}" />`,
  ].join('\n');
}

function renderExploreJsonLd(item, indent) {
  const pad = indent;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: item.title,
    description: item.summary,
    datePublished: item.date,
    dateModified: item.updated,
    inLanguage: 'zh-CN',
    image: OG_IMAGE,
    url: item.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': item.url },
    author: { '@type': 'Person', name: SITE_NAME, url: `${SITE}/` },
    publisher: {
      '@type': 'Person',
      name: SITE_NAME,
      url: `${SITE}/`,
      logo: { '@type': 'ImageObject', url: `${SITE}/assets/img/icon-512.png` },
    },
  };
  const json = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `${pad}  ${line}`)
    .join('\n');
  return `${pad}<script type="application/ld+json">\n${json}\n${pad}</script>`;
}

function renderExploreHeader(item, indent) {
  const pad = indent;
  return [
    `${pad}<p class="ui-kicker" lang="en">${escapeHtml(item.kicker)}</p>`,
    `${pad}<h1>${escapeHtml(item.title)}</h1>`,
    `${pad}<p class="article-lede">`,
    `${pad}  ${escapeHtml(item.summary)}`,
    `${pad}</p>`,
    `${pad}<dl class="article-meta">`,
    `${pad}  <div><dt>发布</dt><dd>${dottedDate(item.date)}</dd></div>`,
    ...(item.updated !== item.date
      ? [`${pad}  <div><dt>更新</dt><dd>${dottedDate(item.updated)}</dd></div>`]
      : []),
    ...(item.tag ? [`${pad}  <div><dt>主题</dt><dd>${escapeHtml(item.tag)}</dd></div>`] : []),
    `${pad}</dl>`,
  ].join('\n');
}

for (const item of explore) {
  let source = read(item.file);
  source = replaceRegion(
    source,
    'meta',
    (indent) => renderExploreHeadMeta(item, indent),
    item.file
  );
  source = replaceRegion(
    source,
    'jsonld',
    (indent) => renderExploreJsonLd(item, indent),
    item.file
  );
  source = replaceRegion(
    source,
    'header',
    (indent) => renderExploreHeader(item, indent),
    item.file
  );
  plan(item.file, source);
}

/* --------------------------------------------------------------- sitemap */

function latestDate() {
  const dates = [...articles, ...explore].map((item) => item.updated);
  dates.push(SITE_UPDATED);
  return dates.sort().at(-1);
}

{
  const entries = [
    { loc: `${SITE}/`, lastmod: latestDate() },
    ...articles.map((article) => ({ loc: article.url, lastmod: article.updated })),
    ...explore.map((item) => ({ loc: item.url, lastmod: item.updated })),
  ];
  const body = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${entry.loc}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n  </url>`
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
  plan('sitemap.xml', xml);
}

/* ------------------------------------------------------------------ feed */

{
  const updated = `${latestDate()}T00:00:00Z`;
  const entries = articles
    .map((article) => {
      const published = `${article.date}T00:00:00Z`;
      const modified = `${article.updated}T00:00:00Z`;
      return [
        `  <entry>`,
        `    <title>${escapeXml(article.title)}</title>`,
        `    <link href="${article.url}" rel="alternate" type="text/html" />`,
        `    <id>${article.url}</id>`,
        `    <published>${published}</published>`,
        `    <updated>${modified}</updated>`,
        ...article.tags.map((tag) => `    <category term="${escapeXml(tag)}" />`),
        `    <summary>${escapeXml(article.summary)}</summary>`,
        `  </entry>`,
      ].join('\n');
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(`${SITE_NAME} · 文章`)}</title>
  <subtitle>${escapeXml('记录项目实践、技术思考与学习过程。')}</subtitle>
  <link href="${SITE}/feed.xml" rel="self" type="application/atom+xml" />
  <link href="${SITE}/" rel="alternate" type="text/html" />
  <id>${SITE}/</id>
  <updated>${updated}</updated>
  <author>
    <name>${escapeXml(SITE_NAME)}</name>
    <uri>${SITE}/</uri>
  </author>
${entries}
</feed>
`;
  plan('feed.xml', xml);
}

/* ------------------------------------------------------------------ apply */

let drifted = [];
for (const [file, content] of planned) {
  const target = path.join(root, file);
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  if (current === content) continue;
  drifted.push(file);
  if (!check) fs.writeFileSync(target, content, 'utf8');
}

if (check) {
  if (drifted.length) {
    console.error('Out of sync with article metadata:');
    for (const file of drifted) console.error(`  - ${file}`);
    console.error('Run `npm run sync` and commit the result.');
    process.exit(1);
  }
  console.log(
    `In sync: ${planned.size} generated files match ${articles.length} articles and ${explore.length} explore pages.`
  );
} else if (drifted.length) {
  console.log(`Updated ${drifted.length} file(s): ${drifted.join(', ')}`);
} else {
  console.log('Nothing to update.');
}
