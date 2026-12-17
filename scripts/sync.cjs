#!/usr/bin/env node
/**
 * Regenerate every surface derived from the content under `pages/`.
 *
 *   node scripts/sync.cjs           # write changes
 *   node scripts/sync.cjs --check   # exit 1 when anything is out of sync
 *
 * Writes:
 *   - index.html .post-list cards, the explore accordion, the GitHub
 *     contribution card (from assets/data/contributions.json) and the project
 *     list (from assets/data/repos.json)
 *   - sitemap.xml (pages + lastmod)
 *   - feed.xml (Atom)
 *   - each article's index.html: `正文.md` rendered to HTML, wrapped in the
 *     shared chrome, with head metadata, JSON-LD, header and TOC
 *   - each explore page's index.html: `page.html` wrapped in the shared chrome
 *   - redirect stubs at the old `writing/` and `explore/` URLs
 *
 * Generated files are build output: `scripts/build.cjs` runs this generator and
 * stages the publishable tree in `_site/`, and CI uploads that directory. The
 * homepage's `sync:` regions are the one exception committed to the repo.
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
  COVER_RATIOS,
  read,
  write,
  exists,
  pageHref,
  pageUrl,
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
const contributions = JSON.parse(read('assets/data/contributions.json'));
const repositories = JSON.parse(read('assets/data/repos.json'));
const planned = new Map();

function plan(file, content) {
  planned.set(file, content);
}

/* ------------------------------------------------------------------ index */

/**
 * Split the committed contribution snapshot into calendar columns.
 *
 * GitHub's graph is one column per week starting on Sunday, with a short
 * final column for the current week, so a plain `slice(-n * 7)` would drift
 * by a day or two. Grouping by weekday keeps the columns aligned no matter
 * when the snapshot was taken.
 */
function contributionColumns(days, count) {
  const columns = [];
  let column = [];

  for (const day of days) {
    const weekday = new Date(`${day[0]}T00:00:00Z`).getUTCDay();
    if (weekday === 0 && column.length) {
      columns.push(column);
      column = [];
    }
    column.push(day);
  }
  if (column.length) columns.push(column);

  return columns.slice(-count);
}

function monthSpans(columns) {
  const months = [];
  for (const column of columns) {
    const month = Number(column[0][0].slice(5, 7));
    const last = months.at(-1);
    if (last && last.month === month) last.span += 1;
    else months.push({ month, span: 1 });
  }
  return months;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CONTRIBUTION_WEEKS = 26;
/* A push inside this window reads as active work rather than parked. */
const RECENT_CUTOFF = (() => {
  const cutoff = new Date(`${SITE_UPDATED}T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 6);
  return cutoff.toISOString().slice(0, 10);
})();

function contributionTitle([date, , count]) {
  return count ? `${date} · ${count} 次贡献` : `${date} · 无贡献`;
}

function renderContributions(data, indent) {
  const pad = indent;
  const columns = contributionColumns(data.days, CONTRIBUTION_WEEKS);
  const days = columns.flat();
  const total = days.reduce((sum, day) => sum + day[2], 0);
  const activeDays = days.filter((day) => day[2] > 0).length;
  const from = days[0][0];
  const to = days.at(-1)[0];
  const months = monthSpans(columns);

  let longestStreak = 0;
  let streak = 0;
  for (const day of days) {
    streak = day[2] > 0 ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
  }

  return [
    `${pad}<div class="ui-card__head">`,
    `${pad}  <h2 class="ui-card__title" id="aside-title">`,
    `${pad}    <span class="ui-dot ui-dot--accent" aria-hidden="true"></span>GitHub 贡献`,
    `${pad}  </h2>`,
    `${pad}  <span class="ui-card__note mono" lang="en">updated ${dottedDate(data.fetched)}</span>`,
    `${pad}</div>`,
    `${pad}<dl class="contrib-stats">`,
    `${pad}  <div>`,
    `${pad}    <dt>近 ${CONTRIBUTION_WEEKS} 周</dt>`,
    `${pad}    <dd>${total}<span class="contrib-stats__unit">次</span></dd>`,
    `${pad}  </div>`,
    `${pad}  <div>`,
    `${pad}    <dt>活跃天数</dt>`,
    `${pad}    <dd>${activeDays}<span class="contrib-stats__unit">天</span></dd>`,
    `${pad}  </div>`,
    `${pad}  <div>`,
    `${pad}    <dt>最长连续</dt>`,
    `${pad}    <dd>${longestStreak}<span class="contrib-stats__unit">天</span></dd>`,
    `${pad}  </div>`,
    `${pad}</dl>`,
    `${pad}<figure class="contrib-graph">`,
    `${pad}  <div class="contrib-graph__months" aria-hidden="true">`,
    ...months.map(
      (month) =>
        `${pad}    <span style="grid-column: span ${month.span}">${MONTH_LABELS[month.month - 1]}</span>`
    ),
    `${pad}  </div>`,
    `${pad}  <div`,
    `${pad}    class="contrib-graph__grid"`,
    `${pad}    role="img"`,
    `${pad}    aria-label="最近 ${CONTRIBUTION_WEEKS} 周（${from} 至 ${to}）共 ${total} 次贡献，${activeDays} 个活跃日。"`,
    `${pad}  >`,
    ...days.map(
      (day) =>
        `${pad}    <span class="contrib-cell" data-level="${day[1]}" title="${contributionTitle(day)}"></span>`
    ),
    `${pad}  </div>`,
    `${pad}  <figcaption class="contrib-legend">`,
    `${pad}    <span class="contrib-legend__scale">`,
    `${pad}      <span>少</span>`,
    ...[0, 1, 2, 3, 4].map(
      (level) =>
        `${pad}      <span class="contrib-cell" data-level="${level}" aria-hidden="true"></span>`
    ),
    `${pad}      <span>多</span>`,
    `${pad}    </span>`,
    `${pad}    <a`,
    `${pad}      class="ui-text-link"`,
    `${pad}      href="https://github.com/ziangdotz"`,
    `${pad}      target="_blank"`,
    `${pad}      rel="me noopener noreferrer"`,
    `${pad}      ><svg class="ui-icon" aria-hidden="true"><use href="#icon-github"></use></svg`,
    `${pad}      >GitHub 主页<svg class="ui-icon ui-icon--sm" aria-hidden="true">`,
    `${pad}        <use href="#icon-arrow-up-right"></use></svg`,
    `${pad}      ><span class="visually-hidden">（新窗口打开）</span></a`,
    `${pad}    >`,
    `${pad}  </figcaption>`,
    `${pad}</figure>`,
  ].join('\n');
}

/**
 * Cover art for a post card.
 *
 * No image files: the cover is an inline SVG whose motif is picked by hashing
 * the slug and whose colours come from CSS custom properties, so it follows
 * the theme for free, costs no request, and can never 404. The wrapper is
 * decorative, so the link's accessible name stays the title.
 *
 * The article's `cover` field picks 16:9 or 4:3; the SVG viewBox and the CSS
 * aspect-ratio come from the same table, so the drawing never distorts.
 */
function renderCover(article, pad) {
  const ratio = COVER_RATIOS[article.cover] || COVER_RATIOS['16:9'];
  const seed = headingId(article.slug).slice(2);
  const variant = parseInt(seed.slice(0, 2), 16) % COVER_MOTIFS.length;
  const motif = COVER_MOTIFS[variant](seed, ratio.width, ratio.height);

  return [
    `<span class="post-item__cover" data-cover="${article.cover}" aria-hidden="true">`,
    `  <svg viewBox="${ratio.viewBox}" role="presentation" focusable="false">`,
    ...motif.map((line) => `    ${line}`),
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

/* Four deterministic motifs, drawn against whatever box the ratio provides. */
const COVER_MOTIFS = [
  /* Concentric arcs */
  (seed, w, h) => {
    const cx = Math.round(w * 0.3 + (parseInt(seed.slice(2, 4), 16) % Math.round(w * 0.4)));
    const cy = Math.round(h * 0.25 + (parseInt(seed.slice(4, 6), 16) % Math.round(h * 0.5)));
    const unit = Math.min(w, h);
    return [
      `<g fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.55">`,
      ...[0.3, 0.44, 0.58, 0.72].map((k) => `  <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * k)}" />`),
      `</g>`,
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 0.08)}" fill="currentColor" opacity="0.9" />`,
    ];
  },
  /* Diagonal rules */
  (seed, w, h) => {
    const gap = 8 + (parseInt(seed.slice(2, 4), 16) % 6);
    const count = Math.ceil((w + h) / gap) + 2;
    return [
      `<g stroke="currentColor" stroke-width="1.1" opacity="0.5">`,
      ...Array.from({ length: count }, (_, i) => {
        const x = -h + i * gap;
        return `  <line x1="${x}" y1="${h}" x2="${x + h}" y2="0" />`;
      }),
      `</g>`,
    ];
  },
  /* Dot matrix */
  (seed, w, h) => {
    const step = 10 + (parseInt(seed.slice(2, 4), 16) % 5);
    const dots = [];
    for (let x = step / 2; x < w; x += step) {
      for (let y = step / 2; y < h; y += step) {
        dots.push(`  <circle cx="${x}" cy="${y}" r="1.6" fill="currentColor" opacity="0.55" />`);
      }
    }
    return dots;
  },
  /* Stacked bars */
  (seed, w, h) => {
    const bars = [];
    const slots = Math.max(5, Math.round(w / 16));
    const slot = w / slots;
    for (let i = 0; i < slots; i += 1) {
      const barH = Math.round(h * (0.15 + ((parseInt(seed.slice(2 + i, 4 + i), 16) || i * 7) % 40) / 100));
      bars.push(
        `  <rect x="${Math.round(i * slot + slot * 0.15)}" y="${h - barH}" width="${Math.round(slot * 0.6)}" height="${barH}" fill="currentColor" opacity="0.6" />`
      );
    }
    return bars;
  },
];

function renderPostCard(article, indent) {
  const pad = indent;
  return [
    `${pad}<article class="post-item">`,
    `${pad}  <a class="post-item__link" href="${escapeHtml(article.href)}">`,
    `${pad}    <span class="post-item__body">`,
    `${pad}      <span class="ui-label">${escapeHtml(article.category)}</span>`,
    `${pad}      <h3>${escapeHtml(article.title)}</h3>`,
    `${pad}      <span class="post-item__excerpt">`,
    `${pad}        ${escapeHtml(article.summary)}`,
    `${pad}      </span>`,
    `${pad}      <span class="post-item__meta">${monthLabel(article.date)} · 约 ${article.minutes} 分钟</span>`,
    `${pad}    </span>`,
    `${pad}    ${renderCover(article, pad)}`,
    `${pad}  </a>`,
    `${pad}</article>`,
  ].join('\n');
}

/**
 * A 26-week commit sparkline.
 *
 * Drawn as a filled area plus a line, both from the same weekly buckets, so the
 * shape is exactly the data. The last point gets a dot: it marks "now" and
 * makes the direction of travel readable at a glance. Scales to the repo's own
 * peak, so a quiet repo still shows its rhythm instead of a flat line.
 */
function renderSparkline(repo) {
  const weeks = repo.weekly;
  if (!Array.isArray(weeks) || weeks.length < 2) return null;

  const W = 220;
  const H = 44;
  const PAD = 4;
  const max = Math.max(...weeks);
  const total = weeks.reduce((sum, n) => sum + n, 0);
  /* A flat zero line would be noise, not information. */
  if (total === 0) return null;

  const step = (W - PAD * 2) / (weeks.length - 1);
  const points = weeks.map((count, index) => {
    const x = PAD + index * step;
    /* A non-zero week always clears the baseline, so one commit is visible. */
    const ratio = max === 0 ? 0 : count / max;
    const y = H - PAD - (count > 0 ? Math.max(ratio, 0.1) : 0) * (H - PAD * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${line} L${points.at(-1)[0]} ${H - PAD} L${points[0][0]} ${H - PAD} Z`;
  const [lastX, lastY] = points.at(-1);

  return {
    total,
    svg: [
      `<svg class="project-spark" viewBox="0 0 ${W} ${H}" role="presentation" focusable="false">`,
      `  <line class="project-spark__base" x1="${PAD}" y1="${H - PAD}" x2="${W - PAD}" y2="${H - PAD}" />`,
      `  <path class="project-spark__area" d="${area}" />`,
      `  <path class="project-spark__line" d="${line}" />`,
      `  <circle class="project-spark__dot" cx="${lastX}" cy="${lastY}" r="2.4" />`,
      `</svg>`,
    ].join('\n'),
  };
}

/**
 * One project row, built from a repository snapshot.
 *
 * Laid out as a single vertical stack inside one card — no second column, no
 * divider — so a long list scans quickly and nothing is repeated. The number
 * and push date share the top line, the chips and the action share the bottom
 * line, which is what keeps the row compact instead of padded out.
 */
function renderProjectCard(repo, index, indent) {
  const pad = indent;
  const number = String(index + 1).padStart(3, '0');
  const name = escapeHtml(repo.name);
  /* Language and licence are both facts about the stack, so they live together. */
  const chips = [repo.language, repo.license, ...repo.topics].filter(Boolean);
  /* Archived wins over the activity heuristic: the repo is frozen on purpose. */
  const status = repo.archived
    ? '已归档'
    : repo.pushed >= RECENT_CUTOFF
      ? '持续迭代'
      : '暂停维护';
  /* No invented prose: when GitHub has no description, state the facts we do
     have (stack, licence, activity) instead of leaving the row half empty. */
  const facts = [
    repo.language ? `${repo.language} 项目` : '公开仓库',
    repo.license ? `${repo.license} 许可` : '',
    repo.archived ? '已归档只读' : repo.pushed >= RECENT_CUTOFF ? '近半年有提交' : '近半年无提交',
  ].filter(Boolean);
  const description = repo.description
    ? escapeHtml(repo.description)
    : escapeHtml(facts.join('，') + '。');
  const spark = renderSparkline(repo);

  return [
    `${pad}<article class="project-item${repo.archived ? ' project-item--archived' : ''}">`,
    `${pad}  <a class="project-item__link" href="${repo.url}" target="_blank" rel="noopener noreferrer">`,
    `${pad}    <span class="project-item__body">`,
    `${pad}      <span class="project-item__head">`,
    `${pad}        <span class="project-identity">`,
    `${pad}          <span class="mono" lang="en">PROJECT / ${number}</span>`,
    ...(repo.archived
      ? [
          `${pad}          <span class="ui-badge">`,
          `${pad}            <span class="ui-dot" aria-hidden="true"></span>已归档`,
          `${pad}          </span>`,
        ]
      : [
          `${pad}          <span class="ui-badge ui-badge--accent">`,
          `${pad}            <span class="ui-dot ui-dot--accent" aria-hidden="true"></span>${status}`,
          `${pad}          </span>`,
        ]),
    ...(repo.stars > 0
      ? [`${pad}          <span class="ui-badge">★ ${repo.stars}</span>`]
      : []),
    `${pad}        </span>`,
    `${pad}      </span>`,
    `${pad}      <span class="project-item__title">`,
    `${pad}        <span class="project-item__title-text title-text">${name}</span>`,
    `${pad}      </span>`,
    `${pad}      <span class="project-description">${description}</span>`,
    ...(chips.length
      ? [
          `${pad}      <span class="ui-chips" aria-hidden="true">`,
          ...chips.map((chip) => `${pad}        <span class="ui-chip">${escapeHtml(chip)}</span>`),
          `${pad}      </span>`,
        ]
      : []),
    `${pad}    </span>`,
    `${pad}    <span class="project-item__panel">`,
    `${pad}      <span class="project-item__panel-head">`,
    `${pad}        <span class="project-item__label">提交活跃度</span>`,
    `${pad}        <span class="project-item__pushed mono" lang="en">${monthLabel(repo.pushed)}</span>`,
    `${pad}      </span>`,
    ...(spark
      ? [
          `${pad}      ${spark.svg.replaceAll('\n', `\n${pad}      `)}`,
          `${pad}      <span class="project-item__panel-foot">`,
          `${pad}        <span class="project-spark__stat mono" lang="en">${spark.total}</span>`,
          `${pad}        <span class="project-spark__unit">次提交 / 26 周</span>`,
          `${pad}      </span>`,
        ]
      : [`${pad}      <span class="project-item__panel-empty">暂无提交记录</span>`]),
    `${pad}    </span>`,
    `${pad}    <span class="visually-hidden">（新窗口打开）</span>`,
    `${pad}  </a>`,
    `${pad}</article>`,
  ].join('\n');
}

function exploreAnchor(item) {
  return `explore-${item.slug}`;
}

/**
 * Decorative art for a collapsed explore rail.
 *
 * MiMo's rails hold a tall product shot; we have no images, so each rail gets an
 * inline SVG in the same four-motif family as the article covers. The motif is
 * picked by hashing the slug, so a page always keeps the same drawing, and it is
 * drawn in `currentColor` so the theme change costs nothing. Purely decorative:
 * `aria-hidden`, no request, cannot 404.
 */
function renderExploreArt(item, index, pad) {
  const seed = headingId(item.slug).slice(2);
  /* The motif is chosen by position, not by hash: six cards in one row would
     collide often, and three identical rails side by side read as a bug. The
     hash still varies the drawing's proportions, so no two rails are the same
     even when they share a family. */
  const variant = index % EXPLORE_MOTIFS.length;
  const w = 60;
  const h = 200;
  return [
    `<span class="explore-item__art" aria-hidden="true">`,
    `  <svg viewBox="0 0 ${w} ${h}" role="presentation" focusable="false">`,
    ...EXPLORE_MOTIFS[variant](seed, w, h).map((line) => `    ${line}`),
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

const EXPLORE_MOTIFS = [
  /* Concentric arcs */
  (seed, w, h) => {
    const cx = Math.round(w * 0.5);
    const cy = Math.round(h * 0.32 + (parseInt(seed.slice(2, 4), 16) % Math.round(h * 0.3)));
    const unit = Math.min(w, h);
    return [
      `<g fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.7">`,
      ...[0.28, 0.42, 0.56, 0.7, 0.84].map(
        (k) => `  <circle cx="${cx}" cy="${cy}" r="${Math.round(unit * k)}" />`
      ),
      `</g>`,
      `<circle cx="${cx}" cy="${cy}" r="2.5" fill="currentColor" />`,
    ];
  },
  /* Vertical rules */
  (seed, w, h) => {
    const gap = 7 + (parseInt(seed.slice(2, 4), 16) % 5);
    const count = Math.ceil(w / gap) + 1;
    return [
      `<g stroke="currentColor" stroke-width="1" opacity="0.6">`,
      ...Array.from(
        { length: count },
        (_, i) => `  <line x1="${i * gap}" y1="0" x2="${i * gap}" y2="${h}" />`
      ),
      `</g>`,
    ];
  },
  /* Dot matrix */
  (seed, w, h) => {
    /* Keep the dot count roughly constant: the same motif is drawn on a 160×90
       cover and a 60×200 rail, and a fixed gap would put 150 circles in one rail
       and 20 in the cover. */
    const step = Math.max(9, Math.round(Math.sqrt((w * h) / 70)));
    const dots = [];
    for (let x = step / 2; x < w; x += step) {
      for (let y = step / 2; y < h; y += step) {
        dots.push(`  <circle cx="${x}" cy="${y}" r="1.3" fill="currentColor" opacity="0.6" />`);
      }
    }
    return dots;
  },
  /* Diagonal hatch */
  (seed, w, h) => {
    const gap = 9 + (parseInt(seed.slice(4, 6), 16) % 5);
    const count = Math.ceil((w + h) / gap) + 1;
    return [
      `<g stroke="currentColor" stroke-width="1" opacity="0.55">`,
      ...Array.from(
        { length: count },
        (_, i) => `  <line x1="${i * gap - h}" y1="${h}" x2="${i * gap}" y2="0" />`
      ),
      `</g>`,
    ];
  },
  /* Stacked bars */
  (seed, w, h) => {
    const bars = [];
    const slots = 9;
    const slot = h / slots;
    for (let i = 0; i < slots; i += 1) {
      const barW = Math.round(w * (0.2 + ((parseInt(seed.slice(2 + i, 4 + i), 16) || i * 5) % 55) / 100));
      bars.push(
        `  <rect x="0" y="${Math.round(i * slot + slot * 0.22)}" width="${barW}" height="${Math.round(slot * 0.5)}" fill="currentColor" opacity="0.55" />`
      );
    }
    return bars;
  },
];

/**
 * One card in the explore accordion.
 *
 * Modelled on MiMo's product matrix: the cards sit side by side, the active one
 * grows (`flex: 4`) and the others collapse to a narrow rail (`flex: 1`).
 *
 * A collapsed card is a spine — tag, title, a tall motif, and a chevron at the
 * foot. An expanded card swaps the motif for the summary, the outline and the
 * link. The header is a real link to the page, so without JS the card still
 * works; with JS it becomes a disclosure that opens the card in place.
 */
function renderExploreItem(item, index, indent) {
  const pad = indent;
  const anchor = exploreAnchor(item);
  const selected = index === 0;
  const headings = extractExploreHeadings(item.pageHtml);

  return [
    `${pad}<article`,
    `${pad}  class="explore-item${selected ? ' is-active' : ''}"`,
    `${pad}  id="${anchor}"`,
    `${pad}  data-explore-target="${anchor}"`,
    `${pad}>`,
    `${pad}  <a`,
    `${pad}    class="explore-item__head"`,
    `${pad}    href="${escapeHtml(item.href)}"`,
    `${pad}    id="${anchor}-head"`,
    `${pad}    aria-controls="${anchor}-panel"`,
    `${pad}    aria-expanded="${selected}"`,
    `${pad}    data-explore-head="${anchor}"`,
    `${pad}  >`,
    `${pad}    <span class="explore-item__tag">${escapeHtml(item.tag || item.kicker)}</span>`,
    `${pad}      <span class="explore-item__title">`,
    `${pad}        <span class="explore-item__title-text title-text">${escapeHtml(item.title)}</span>`,
    `${pad}      </span>`,
    `${pad}  </a>`,
    renderExploreArt(item, index, `${pad}  `),
    `${pad}  <div`,
    `${pad}    class="explore-item__body"`,
    `${pad}    id="${anchor}-panel"`,
    `${pad}    role="region"`,
    `${pad}    aria-labelledby="${anchor}-head"`,
    `${pad}  >`,
    `${pad}    <p class="explore-item__kicker" lang="en">${escapeHtml(item.kicker)}</p>`,
    `${pad}    <p class="explore-item__summary">${escapeHtml(item.summary)}</p>`,
    ...(headings.length
      ? [
          `${pad}    <ul class="explore-item__outline">`,
          ...headings.map((heading) => `${pad}      <li>${escapeHtml(heading)}</li>`),
          `${pad}    </ul>`,
        ]
      : []),
    `${pad}    <div class="explore-item__foot">`,
    `${pad}      <span class="explore-item__meta">${monthLabel(item.updated)}</span>`,
    `${pad}      <a class="ui-text-link explore-item__open" href="${escapeHtml(item.href)}"`,
    `${pad}        >进入探索页面<svg class="ui-icon ui-icon--sm" aria-hidden="true">`,
    `${pad}          <use href="#icon-arrow-right"></use></svg`,
    `${pad}      ></a>`,
    `${pad}    </div>`,
    `${pad}  </div>`,
    `${pad}  <span class="explore-item__cue" aria-hidden="true">`,
    `${pad}    <svg viewBox="0 0 12 12" focusable="false">`,
    `${pad}      <path d="M10.25 4.72 9.55 4.01 6.01 7.55 2.48 4.01 1.77 4.72 5.66 8.61 6.01 8.96Z" />`,
    `${pad}    </svg>`,
    `${pad}  </span>`,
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
    'contributions',
    (indent) => renderContributions(contributions, indent),
    'index.html'
  );
  source = replaceRegion(
    source,
    'projects',
    (indent) =>
      repositories.repos.map((repo, index) => renderProjectCard(repo, index, indent)).join('\n\n'),
    'index.html'
  );
  plan('index.html', source);
}

/* --------------------------------------------------------------- articles */

/* ------------------------------------------------------------- page shell */

/** Indent every non-empty line of a block, so generated HTML stays readable. */
function indentBlock(block, pad) {
  return block
    .split('\n')
    .map((line) => (line.trim() ? `${pad}${line}` : line))
    .join('\n');
}

/**
 * The shared chrome every content page is built from.
 *
 * Pages live three directories deep (`pages/<collection>/<title>/`), so every
 * reference is root-absolute: a `../` chain would have to be counted correctly
 * in three different files, and a wrong count is a silent 404. The homepage
 * uses relative paths because it sits at the root anyway.
 *
 * `theme` decides which nav tab is current and what the back link says.
 */
function renderShell(options) {
  const {
    meta,
    jsonld,
    header,
    toc = '',
    body,
    backHref,
    backLabel,
    extraHead = '',
    extraAssets = '',
    theme,
  } = options;

  const navCurrent = (tab) =>
    tab === theme ? ' aria-current="location"' : '';

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#ffffff" />
    <script data-theme-bootstrap>
      /* Theme, resolved before first paint. Keep identical on every page. */
      (() => {
        let stored = 'system';
        try {
          const saved = localStorage.getItem('site-theme');
          if (saved === 'light' || saved === 'dark' || saved === 'system') stored = saved;
        } catch {
          /* No storage: follow the system preference. */
        }
        const root = document.documentElement;
        if (stored === 'system') delete root.dataset.theme;
        else root.dataset.theme = stored;
        const dark =
          stored === 'dark' ||
          (stored === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = dark ? '#0f0f0f' : '#ffffff';
      })();
    </script>
    <script src="/assets/js/site.js" defer></script>
${meta}

    <link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32" type="image/png" />
    <link rel="icon" href="/assets/img/favicon-16.png" sizes="16x16" type="image/png" />
    <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <link rel="alternate" type="application/atom+xml" title="ziangdotz · 文章" href="/feed.xml" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link
      rel="preload"
      href="/assets/fonts/InterVariable.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link rel="stylesheet" href="/assets/css/style.css" />${extraAssets}
${jsonld}
  </head>
  <body>
    <a class="skip-link" href="#content">跳到主要内容</a>

    <svg class="svg-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <symbol id="icon-arrow-up" viewBox="0 0 24 24"><path d="m6 10 6-6 6 6M12 4v16" /></symbol>
      <symbol id="icon-sun" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </symbol>
      <symbol id="icon-moon" viewBox="0 0 24 24">
        <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z" />
      </symbol>
    </svg>

    <header class="site-header">
      <div class="ui-container header-inner">
        <a class="wordmark" href="/index.html" aria-label="ziangdotz，返回首页">
          <span class="brand-mark" aria-hidden="true">Z</span>
        </a>
        <nav class="site-nav ui-tabs" aria-label="站内导航">
          <a lang="en" href="/index.html">overview</a>
          <a lang="en" href="/index.html#writing"${navCurrent('writing')}>writing</a>
          <a lang="en" href="/index.html#projects"${navCurrent('projects')}>projects</a>
          <a lang="en" href="/index.html#explore"${navCurrent('explore')}>explore</a>
        </nav>
        <div class="header-tools">
          <button
            class="ui-icon-button theme-toggle"
            id="theme-toggle"
            type="button"
            aria-label="切换颜色主题"
            title="切换颜色主题"
            hidden
          >
            <svg class="ui-icon theme-icon-sun" aria-hidden="true">
              <use href="#icon-sun"></use>
            </svg>
            <svg class="ui-icon theme-icon-moon" aria-hidden="true">
              <use href="#icon-moon"></use>
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main id="content" class="ui-container page-main" tabindex="-1">
      <article class="article">
        <header class="article-header">
${header}
        </header>
${toc}
        <div class="prose">
${body}
        </div>

        <footer class="article-footer">
          <a href="${backHref}">← ${backLabel}</a>
          <span>持续更新</span>
        </footer>
      </article>
    </main>

    <footer class="ui-container site-footer">
      <div>
        <a class="footer-brand" href="/index.html"
          >ziangdotz<span aria-hidden="true">.</span></a
        ><span class="footer-tagline">保持好奇，持续构建。</span>
      </div>
      <p class="copyright">© <span data-current-year>2026</span> · GitHub Pages</p>
      <a class="back-to-top" href="#content"
        >回到顶部<svg class="ui-icon ui-icon--sm" aria-hidden="true">
          <use href="#icon-arrow-up"></use></svg
      ></a>
    </footer>
  </body>
</html>
`;
}

/* --------------------------------------------------------------- articles */

function renderHeadMeta(article, indent) {
  const pad = indent;
  const title = `${article.title} · ${SITE_NAME}`;
  const lines = [
    `${pad}<title>${escapeHtml(title)}</title>`,
    `${pad}<meta name="description" content="${escapeHtml(article.summary)}" />`,
    `${pad}<meta name="author" content="${SITE_NAME}" />`,
    `${pad}<link rel="canonical" href="${escapeHtml(article.url)}" />`,
    `${pad}<meta name="robots" content="index, follow" />`,
    '',
    `${pad}<meta property="og:type" content="article" />`,
    `${pad}<meta property="og:site_name" content="${SITE_NAME}" />`,
    `${pad}<meta property="og:locale" content="zh_CN" />`,
    `${pad}<meta property="og:title" content="${escapeHtml(article.title)}" />`,
    `${pad}<meta property="og:description" content="${escapeHtml(article.summary)}" />`,
    `${pad}<meta property="og:url" content="${escapeHtml(article.url)}" />`,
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
  const headings = [...article.bodyHtml.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)].map(
    (match) => ({ id: match[1], text: headingText(match[2]) })
  );

  const page = renderShell({
    theme: 'writing',
    meta: renderHeadMeta(article, '    '),
    jsonld: renderJsonLd(article, '    '),
    header: renderArticleHeader(article, '          '),
    toc: renderToc(headings, '        '),
    body: indentBlock(article.bodyHtml, '          '),
    backHref: '/index.html#writing',
    backLabel: '返回文章列表',
  });

  plan(`${article.file.replace(/正文\.md$/, 'index.html')}`, page);
}

/* ---------------------------------------------------------------- explore */

function renderExploreHeadMeta(item, indent) {
  const pad = indent;
  const title = `${item.title} · ${SITE_NAME}`;
  return [
    `${pad}<title>${escapeHtml(title)}</title>`,
    `${pad}<meta name="description" content="${escapeHtml(item.summary)}" />`,
    `${pad}<meta name="author" content="${SITE_NAME}" />`,
    `${pad}<link rel="canonical" href="${escapeHtml(item.url)}" />`,
    `${pad}<meta name="robots" content="index, follow" />`,
    '',
    `${pad}<meta property="og:type" content="article" />`,
    `${pad}<meta property="og:site_name" content="${SITE_NAME}" />`,
    `${pad}<meta property="og:locale" content="zh_CN" />`,
    `${pad}<meta property="og:title" content="${escapeHtml(item.title)}" />`,
    `${pad}<meta property="og:description" content="${escapeHtml(item.summary)}" />`,
    `${pad}<meta property="og:url" content="${escapeHtml(item.url)}" />`,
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
  /* An explore page owns its own markup, so it may ship its own stylesheet or
   * script next to it. Both are optional: the directory exists either way. */
  const assets = [
    exists(`${path.dirname(item.file)}/assets/page.css`)
      ? `\n    <link rel="stylesheet" href="${escapeHtml(item.href)}assets/page.css" />`
      : '',
  ].join('');
  const scripts = exists(`${path.dirname(item.file)}/assets/page.js`)
    ? `\n    <script src="${escapeHtml(item.href)}assets/page.js" defer></script>`
    : '';

  const page = renderShell({
    theme: 'explore',
    meta: renderExploreHeadMeta(item, '    '),
    jsonld: renderExploreJsonLd(item, '    '),
    header: renderExploreHeader(item, '          '),
    body: indentBlock(item.pageHtml, '          '),
    backHref: '/index.html#explore',
    backLabel: '返回探索列表',
    extraAssets: assets,
  }).replace('  </body>', `${scripts}\n  </body>`);

  plan(item.file.replace(/page\.html$/, 'index.html'), page);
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
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${entry.lastmod}</lastmod>\n  </url>`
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
        `    <link href="${escapeXml(article.url)}" rel="alternate" type="text/html" />`,
        `    <id>${escapeXml(article.url)}</id>`,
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

/* ------------------------------------------------------------- redirects */

/**
 * Stubs for the pre-`pages/` URLs.
 *
 * The site moved from `writing/<slug>.html` and `explore/<slug>.html` to
 * `pages/<collection>/<title>/`. GitHub Pages cannot issue a server redirect,
 * so each old path keeps a tiny page that forwards and declares the canonical
 * URL. Search engines follow the canonical, people follow the meta refresh,
 * and nothing that was ever shared 404s.
 *
 * The slug → directory map is written into the stub, not read at runtime, so a
 * stub keeps working even after the content it points at is renamed again.
 */
const REDIRECTS = [
  {
    old: 'design-tokens',
    title: '一套能撑住深浅色的设计变量',
    collection: 'notes',
  },
  {
    old: 'no-build-personal-site',
    title: '为什么这个站点没有构建步骤',
    collection: 'notes',
  },
  { old: 'pelican-bicycle', title: '鹈鹕自行车：模型对比', collection: 'explore' },
  { old: 'useless-blank-page', title: '无用空白页面', collection: 'explore' },
  { old: 'cursor-trail', title: '光标拖尾的实验', collection: 'explore' },
  { old: 'quiet-scroll', title: '安静的滚动', collection: 'explore' },
  { old: 'one-color', title: '只用一种颜色', collection: 'explore' },
  { old: 'slow-network', title: '慢网络下的首页', collection: 'explore' },
];

for (const redirect of REDIRECTS) {
  const folder = redirect.collection === 'notes' ? 'writing' : 'explore';
  const target = pageHref(redirect.collection, redirect.title);
  plan(
    `${folder}/${redirect.old}.html`,
    `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(redirect.title)} · ${SITE_NAME}</title>
    <link rel="canonical" href="${escapeHtml(pageUrl(redirect.collection, redirect.title))}" />
    <meta name="robots" content="noindex, follow" />
    <meta http-equiv="refresh" content="0; url=${escapeHtml(target)}" />
    <link rel="stylesheet" href="/assets/css/style.css" />
  </head>
  <body>
    <main class="ui-container page-main">
      <p>这一页已经搬家：<a href="${escapeHtml(target)}">${escapeHtml(redirect.title)}</a>。</p>
    </main>
    <script>
      location.replace(${JSON.stringify(target)});
    </script>
  </body>
</html>
`
  );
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
