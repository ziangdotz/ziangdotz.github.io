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
 *   - each explore page's index.html: `page.html` emitted as a bare document
 *     (shared head only; no site header/footer, body structure is authored)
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
  listArticles,
  listExplore,
  dottedDate,
  monthLabel,
  chineseMonth,
  normalizeFacets,
  normalizeSearch,
  exploreHref,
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

/* Homepage previews stay short; every collection has a full archive page. */
const HOME_LIMITS = {
  writing: 4,
  projects: 4,
  explore: 5,
};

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
    `${pad}  <div class="contrib-refresh">`,
    `${pad}    <span class="ui-card__note mono" lang="en" data-contrib-updated>updated ${dottedDate(data.fetched)}</span>`,
    `${pad}    <button`,
    `${pad}      type="button"`,
    `${pad}      class="ui-icon-button contrib-refresh__button"`,
    `${pad}      data-contrib-refresh`,
    `${pad}      aria-label="刷新 GitHub 贡献"`,
    `${pad}      title="刷新 GitHub 贡献"`,
    `${pad}      hidden`,
    `${pad}    >`,
    `${pad}      <svg class="ui-icon" aria-hidden="true"><use href="#icon-refresh"></use></svg>`,
    `${pad}    </button>`,
    `${pad}  </div>`,
    `${pad}</div>`,
    `${pad}<dl class="contrib-stats">`,
    `${pad}  <div>`,
    `${pad}    <dt>近 ${CONTRIBUTION_WEEKS} 周</dt>`,
    `${pad}    <dd><span data-contrib-stat="total">${total}</span><span class="contrib-stats__unit">次</span></dd>`,
    `${pad}  </div>`,
    `${pad}  <div>`,
    `${pad}    <dt>活跃天数</dt>`,
    `${pad}    <dd><span data-contrib-stat="active">${activeDays}</span><span class="contrib-stats__unit">天</span></dd>`,
    `${pad}  </div>`,
    `${pad}  <div>`,
    `${pad}    <dt>最长连续</dt>`,
    `${pad}    <dd><span data-contrib-stat="streak">${longestStreak}</span><span class="contrib-stats__unit">天</span></dd>`,
    `${pad}  </div>`,
    `${pad}</dl>`,
    `${pad}<figure class="contrib-graph">`,
    `${pad}  <div class="contrib-graph__months" aria-hidden="true" data-contrib-months>`,
    ...months.map(
      (month) =>
        `${pad}    <span style="grid-column: span ${month.span}">${MONTH_LABELS[month.month - 1]}</span>`
    ),
    `${pad}  </div>`,
    `${pad}  <div`,
    `${pad}    class="contrib-graph__grid"`,
    `${pad}    role="img"`,
    `${pad}    data-contrib-grid`,
    `${pad}    aria-label="最近 ${CONTRIBUTION_WEEKS} 周（${from} 至 ${to}）共 ${total} 次贡献，${activeDays} 个活跃日。"`,
    `${pad}  >`,
    ...days.map(
      (day) =>
        `${pad}    <span class="contrib-cell" data-level="${day[1]}" data-date="${day[0]}" data-count="${day[2]}" title="${contributionTitle(day)}"></span>`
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
    `${pad}<p class="contrib-refresh__status" role="status" aria-live="polite" data-contrib-status></p>`,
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
function renderCoverFrame(motif, ratioLabel, pad) {
  const ratio = COVER_RATIOS[ratioLabel] || COVER_RATIOS['16:9'];
  return [
    `<span class="post-item__cover" data-cover="${ratioLabel}" aria-hidden="true">`,
    `  <svg viewBox="${ratio.viewBox}" role="presentation" focusable="false">`,
    ...motif.map((line) => `    ${line}`),
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

function renderCover(article, pad) {
  const ratioLabel = COVER_RATIOS[article.cover] ? article.cover : '16:9';
  const seed = headingId(article.slug).slice(2);
  const variant = parseInt(seed.slice(0, 2), 16) % COVER_MOTIFS.length;
  return renderCoverFrame(COVER_MOTIFS[variant](seed, COVER_RATIOS[ratioLabel].width, COVER_RATIOS[ratioLabel].height), ratioLabel, pad);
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
function projectStatus(repo) {
  if (repo.archived) return { code: 'archived', label: '已归档' };
  if (repo.pushed >= RECENT_CUTOFF) return { code: 'active', label: '持续迭代' };
  return { code: 'paused', label: '暂停维护' };
}

function projectFacets(repo) {
  return normalizeFacets(Array.isArray(repo.topics) ? repo.topics : []);
}

function renderProjectCard(repo, index, indent, options = {}) {
  const pad = indent;
  const number = String(index + 1).padStart(3, '0');
  const name = escapeHtml(repo.name);
  /* Language and licence are both facts about the stack, so they live together. */
  const chips = [repo.language, repo.license, ...repo.topics].filter(Boolean);
  /* Archived wins over the activity heuristic: the repo is frozen on purpose. */
  const status = projectStatus(repo);
  const facets = projectFacets(repo);
  const search = normalizeSearch([
    repo.name,
    repo.language,
    repo.license,
    ...(Array.isArray(repo.topics) ? repo.topics : []),
    status.label,
  ]);
  const filterAttrs = options.filterable
    ? [
        ` data-archive-item`,
        ` data-language="${escapeXml(String(repo.language || ''))}"`,
        ` data-status="${status.code}"`,
        ` data-facets="${escapeXml(JSON.stringify(facets))}"`,
        ` data-search="${escapeXml(search)}"`,
      ].join('')
    : '';
  /* The description line carries the repository's latest commit id instead of
     prose. A repo with no commits yet falls back to the facts we do have. */
  const facts = [
    repo.language ? `${repo.language} 项目` : '公开仓库',
    repo.license ? `${repo.license} 许可` : '',
    repo.archived ? '已归档只读' : repo.pushed >= RECENT_CUTOFF ? '近半年有提交' : '近半年无提交',
  ].filter(Boolean);
  const rawCommit = typeof repo.commit === 'string' ? repo.commit.trim() : '';
  const commit = /^[0-9a-f]{40}$/.test(rawCommit) ? rawCommit : '';
  const short = commit.slice(0, 7);
  const repoUrl = String(repo.url || '').replace(/\/$/, '');
  const commitUrl = `${repoUrl}/commit/${commit}`;
  const description = commit
    ? `最新提交 <a class="project-commit" href="${escapeXml(commitUrl)}" target="_blank" rel="noopener noreferrer"><span class="mono" lang="en">${escapeHtml(short)}</span><span class="visually-hidden">（新窗口打开）</span></a>`
    : escapeHtml(facts.join('，') + '。');
  const spark = renderSparkline(repo);

  return [
    `${pad}<article class="project-item${repo.archived ? ' project-item--archived' : ''}" data-repo="${escapeXml(String(repo.name || ''))}"${filterAttrs}>`,
    `${pad}  <div class="project-item__inner">`,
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
          `${pad}            <span class="ui-dot ui-dot--accent" aria-hidden="true"></span>${status.label}`,
          `${pad}          </span>`,
        ]),
    ...(repo.stars > 0
      ? [`${pad}          <span class="ui-badge">★ ${repo.stars}</span>`]
      : []),
    `${pad}        </span>`,
    `${pad}      </span>`,
    `${pad}      <a class="project-item__link" href="${escapeXml(String(repo.url || ''))}" target="_blank" rel="noopener noreferrer">`,
    `${pad}        <span class="project-item__title">`,
    `${pad}          <span class="project-item__title-text title-text">${name}</span>`,
    `${pad}        </span>`,
    `${pad}        <span class="visually-hidden">（新窗口打开）</span>`,
    `${pad}      </a>`,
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
    `${pad}  </div>`,
    `${pad}</article>`,
  ].join('\n');
}

function exploreAnchor(item) {
  return `explore-${item.slug}`;
}

function artRect(x, y, width, height, rx = 0) {
  return `<rect x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(width)}" height="${Math.round(height)}"${rx ? ` rx="${Math.round(rx)}"` : ''} />`;
}

function artLine(x1, y1, x2, y2, width) {
  return `<line x1="${Math.round(x1)}" y1="${Math.round(y1)}" x2="${Math.round(x2)}" y2="${Math.round(y2)}"${width ? ` stroke-width="${width}"` : ''} />`;
}

function artCircle(cx, cy, r) {
  return `<circle cx="${Math.round(cx)}" cy="${Math.round(cy)}" r="${Math.round(Math.max(1, r))}" />`;
}

function artPath(d) {
  return `<path d="${d}" />`;
}

function artFrame(...items) {
  return [
    `<g fill="none" stroke="currentColor" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round">`,
    ...items.flat(),
    `</g>`,
  ];
}

/**
 * Quiet line art for explore items: exactly two kinds of subject.
 *
 * Every explore item is either a website or a desktop tool, so the rail draws
 * only those two scenes and nothing else. Each scene is one window laid out on
 * a wide `640×460` canvas — frame, chrome bar, columns and large blocks — with
 * `stroke-width: 0.9` in `currentColor`.
 *
 * The canvas is authored wide so the expanded card can use its full width to
 * show the complete scene. The collapsed rail keeps the original narrow look
 * by displaying only the left slice of the same canvas via
 * `preserveAspectRatio="xMinYMid slice"`: everything visible in the rail stays
 * exactly where it was, and expanding reveals the rest of the window to the
 * right. The `160×90` archive cover scales the same canvas down, centred.
 *
 * Everything is `currentColor` on transparent, decorative (`aria-hidden`).
 */
const EXPLORE_CANVAS = { width: 640, height: 460 };

const EXPLORE_MOTIFS = [
  /* Website: browser chrome, navigation row, hero copy, feature card and a
     wide hero banner. */
  () =>
    artFrame(
      artRect(8, 16, 624, 428, 12),
      artLine(8, 60, 632, 60),
      artCircle(26, 38, 4),
      artCircle(42, 38, 4),
      artCircle(58, 38, 4),
      artRect(76, 28, 468, 20, 10),
      artRect(89, 35, 7, 7, 2),
      artPath('M90.5 35 V34.4 a2 2 0 0 1 4 0 V35'),
      artLine(106, 38, 250, 38),
      artCircle(566, 38, 5),
      artLine(570, 42, 575, 47),
      artCircle(596, 38, 11),
      artCircle(596, 35, 3),
      artPath('M590 45.5 a6 6 0 0 1 12 0'),
      artLine(8, 110, 632, 110),
      artRect(32, 72, 26, 26, 7),
      artPath('M37 89 L43 80 L47 85 L51 81 L53 89'),
      artLine(66, 85, 116, 85),
      artRect(142, 73, 48, 24, 12),
      artLine(152, 85, 180, 85),
      artRect(198, 73, 42, 24, 12),
      artLine(208, 85, 230, 85),
      artRect(248, 73, 52, 24, 12),
      artLine(258, 85, 290, 85),
      artLine(468, 85, 508, 85),
      artRect(536, 72, 72, 26, 13),
      artLine(554, 85, 590, 85),
      artRect(32, 134, 96, 24, 12),
      artCircle(46, 146, 3),
      artLine(56, 146, 112, 146),
      artLine(32, 184, 356, 184, 1.6),
      artLine(32, 210, 288, 210, 1.6),
      artLine(32, 238, 336, 238),
      artLine(32, 256, 264, 256),
      artRect(32, 278, 112, 32, 8),
      artLine(48, 294, 100, 294),
      artLine(110, 294, 124, 294),
      artLine(119, 290, 124, 294),
      artLine(119, 298, 124, 294),
      artRect(158, 278, 110, 32, 8),
      artCircle(176, 294, 6),
      artPath('M174.5 291 L180 294 L174.5 297 Z'),
      artLine(190, 294, 252, 294),
      artRect(404, 132, 204, 178, 10),
      artCircle(426, 152, 6),
      artCircle(426, 152, 2),
      artLine(440, 152, 508, 152, 1.6),
      artCircle(572, 152, 2),
      artCircle(580, 152, 2),
      artCircle(588, 152, 2),
      artLine(420, 172, 484, 172),
      artLine(420, 270, 592, 270),
      artPath('M424 252 L456 232 L488 242 L522 212 L554 226 L588 204'),
      artCircle(456, 232, 2),
      artCircle(522, 212, 2),
      artCircle(588, 204, 2),
      artCircle(426, 288, 3),
      artLine(434, 288, 472, 288),
      artCircle(486, 288, 3),
      artLine(494, 288, 528, 288),
      artCircle(540, 288, 3),
      artLine(548, 288, 580, 288),
      artRect(32, 330, 576, 90, 10),
      artRect(48, 344, 100, 22, 11),
      artCircle(60, 355, 3),
      artLine(68, 355, 132, 355),
      artCircle(566, 362, 12),
      artPath(
        'M110 404 L168 356 L204 384 L250 336 L296 388 L338 360 L382 396 L428 344 L476 388 L520 352 L562 388 L592 404'
      )
    ),

  /* Desktop tool: document tab, tool rail, a selected vector illustration on
     the canvas, layer/chart cards and a full inspector panel. */
  () =>
    artFrame(
      artRect(8, 16, 624, 428, 12),
      artLine(8, 60, 632, 60),
      artCircle(26, 38, 4),
      artCircle(42, 38, 4),
      artCircle(58, 38, 4),
      artRect(76, 28, 168, 20, 10),
      artRect(88, 32, 9, 12, 2),
      artLine(106, 38, 196, 38),
      artLine(224, 34, 232, 42),
      artLine(232, 34, 224, 42),
      artRect(524, 28, 56, 20, 10),
      artLine(536, 38, 560, 38),
      artPath('M566 36 L570 40 L574 36'),
      artCircle(602, 38, 10),
      artCircle(602, 35, 3),
      artPath('M597 44 a5 5 0 0 1 10 0'),
      artLine(64, 60, 64, 444),
      artRect(24, 74, 24, 24, 6),
      artPath('M31.5 80 L31.5 92 L35 88.7 L37.7 93.6 L39.9 92.5 L37.2 87.8 L40.9 87 Z'),
      artLine(30, 118, 42, 118),
      artLine(30, 126, 42, 126),
      artLine(32, 114, 32, 130),
      artLine(40, 114, 40, 130),
      artPath('M36 148 L42 158 L36 168 L30 158 Z'),
      artCircle(36, 158, 2),
      artLine(29, 188, 43, 188),
      artLine(36, 188, 36, 201),
      artPath('M36 220 L46 226 L36 232 L26 226 Z'),
      artPath('M26 232 L36 238 L46 232'),
      artLine(24, 252, 48, 252),
      artRect(32, 342, 16, 16, 4),
      artRect(24, 350, 16, 16, 4),
      artLine(24, 382, 48, 382),
      artCircle(36, 407, 9),
      artCircle(36, 404, 3),
      artPath('M30 413.5 a6 6 0 0 1 12 0'),
      artRect(80, 80, 416, 340, 8),
      artRect(120, 160, 224, 152, 6),
      artCircle(302, 196, 15),
      artPath('M136 296 L176 236 L206 268 L242 222 L278 264 L300 242 L328 296'),
      artRect(116, 156, 8, 8, 2),
      artRect(340, 156, 8, 8, 2),
      artRect(116, 308, 8, 8, 2),
      artRect(340, 308, 8, 8, 2),
      artLine(232, 146, 232, 160),
      artCircle(232, 142, 4),
      artRect(376, 144, 104, 104, 6),
      artLine(388, 160, 432, 160, 1.6),
      artCircle(456, 160, 2),
      artCircle(464, 160, 2),
      artRect(388, 172, 16, 16, 4),
      artLine(412, 180, 464, 180),
      artRect(388, 196, 16, 16, 4),
      artLine(412, 204, 452, 204),
      artRect(388, 220, 16, 16, 4),
      artLine(412, 228, 458, 228),
      artRect(376, 264, 104, 88, 6),
      artLine(388, 280, 438, 280, 1.6),
      artCircle(464, 280, 2),
      artLine(388, 336, 464, 336),
      artPath('M388 328 L400 312 L414 320 L430 298 L446 308 L464 292'),
      artCircle(464, 292, 3),
      artRect(96, 388, 76, 22, 11),
      artCircle(108, 399, 3),
      artLine(116, 399, 132, 399),
      artLine(140, 399, 160, 399),
      artLine(520, 60, 520, 444),
      artLine(536, 88, 588, 88, 1.6),
      artCircle(598, 88, 2),
      artCircle(606, 88, 2),
      artCircle(614, 88, 2),
      artRect(536, 102, 36, 20, 5),
      artLine(545, 112, 563, 112),
      artRect(580, 102, 36, 20, 5),
      artLine(589, 112, 607, 112),
      artRect(536, 130, 36, 20, 5),
      artLine(545, 140, 563, 140),
      artRect(580, 130, 36, 20, 5),
      artLine(589, 140, 607, 140),
      artLine(536, 166, 616, 166),
      artLine(536, 184, 580, 184, 1.6),
      artLine(602, 184, 610, 184),
      artLine(606, 180, 606, 188),
      artLine(536, 206, 616, 206),
      artCircle(580, 206, 5),
      artCircle(580, 206, 2),
      artCircle(549, 232, 6),
      artCircle(567, 232, 6),
      artCircle(567, 232, 2),
      artCircle(585, 232, 6),
      artCircle(603, 232, 6),
      artLine(536, 254, 616, 254),
      artLine(536, 272, 584, 272, 1.6),
      artLine(602, 272, 610, 272),
      artLine(606, 268, 606, 276),
      artLine(536, 298, 570, 298),
      artRect(586, 291, 30, 14, 7),
      artCircle(609, 298, 4),
      artLine(536, 324, 562, 324),
      artRect(586, 317, 30, 14, 7),
      artCircle(593, 324, 4),
      artLine(536, 350, 574, 350),
      artRect(586, 343, 30, 14, 7),
      artCircle(609, 350, 4),
      artLine(536, 370, 616, 370),
      artRect(536, 392, 80, 28, 7),
      artLine(558, 406, 594, 406)
    ),
];


function exploreMotif(item) {
  const order = explore.findIndex((entry) => entry.slug === item.slug);
  const variant = (order === -1 ? 0 : order) % EXPLORE_MOTIFS.length;
  return EXPLORE_MOTIFS[variant];
}

function renderExploreArt(item, index, pad) {
  const { width, height } = EXPLORE_CANVAS;
  return [
    `<span class="explore-item__art" aria-hidden="true">`,
    `  <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMid slice" role="presentation" focusable="false">`,
    ...exploreMotif(item)().map((line) => `    ${line}`),
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

function renderExploreCover(item, index, pad) {
  const { width, height } = EXPLORE_CANVAS;
  const ratio = COVER_RATIOS['16:9'];
  const scale = Math.min(ratio.width / width, ratio.height / height);
  const tx = (ratio.width - width * scale) / 2;
  const ty = (ratio.height - height * scale) / 2;
  return [
    `<span class="post-item__cover" data-cover="16:9" aria-hidden="true">`,
    `  <svg viewBox="${ratio.viewBox}" role="presentation" focusable="false">`,
    `    <g transform="translate(${Number(tx.toFixed(2))} ${Number(ty.toFixed(2))}) scale(${Number(scale.toFixed(4))})">`,
    ...exploreMotif(item)().map((line) => `      ${line}`),
    `    </g>`,
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

/**
 * Complete version of the rail's motif, shown when an explore item opens.
 *
 * The collapsed rail shows the left slice of the `640×460` window; opening the
 * card uses the full width to reveal the rest of the same drawing to the right
 * (no re-layout, no letterboxing). `data-explore-preview="mock"` marks the slot
 * the future capture workflow replaces with real screenshots; the wrapper
 * remains `aria-hidden` decoration.
 */
function renderExplorePreview(item, index, pad) {
  const { width, height } = EXPLORE_CANVAS;
  return [
    `<span class="explore-item__preview" data-explore-preview="mock" aria-hidden="true">`,
    `  <svg viewBox="0 0 ${width} ${height}" role="presentation" focusable="false">`,
    ...exploreMotif(item)().map((line) => `    ${line}`),
    `  </svg>`,
    `</span>`,
  ]
    .map((line) => `${pad}${line}`)
    .join('\n');
}

/**
 * One card in the explore accordion, following MiMo's product matrix:
 * the cards sit side by side, the active one grows (`flex: 4`) and the other
 * cards collapse to a narrow rail (`flex: 1`).
 *
 * A collapsed card is a spine — tag, title and sparse browser/tool line art;
 * no chevron sits at the foot. An expanded card swaps that line art for a
 * large simulated page preview (until the preview workflow replaces the mock),
 * with only the month/link footer below; no descriptive copy sits in the card.
 * The header is a real link to the page, so without JS the card still works;
 * with JS it becomes a disclosure that opens the card in place.
 */
function renderExploreItem(item, index, indent) {
  const pad = indent;
  const anchor = exploreAnchor(item);
  const selected = index === 0;
  const target = exploreHref(item);
  const external = Boolean(item.externalLink);

  return [
    `${pad}<article`,
    `${pad}  class="explore-item${selected ? ' is-active' : ''}"`,
    `${pad}  id="${anchor}"`,
    `${pad}  data-explore-target="${anchor}"`,
    `${pad}>`,
    `${pad}  <a`,
    `${pad}    class="explore-item__head"`,
    `${pad}    href="${escapeHtml(target)}"`,
    `${pad}    target="_blank"`,
    `${pad}    rel="noopener noreferrer"`,
    `${pad}    id="${anchor}-head"`,
    `${pad}    aria-controls="${anchor}-panel"`,
    `${pad}    aria-expanded="${selected}"`,
    `${pad}    data-explore-head="${anchor}"`,
    `${pad}  >`,
    `${pad}    <span class="explore-item__tag">${escapeHtml(item.tag || item.kicker)}</span>`,
    `${pad}      <span class="explore-item__title">`,
    `${pad}        <span class="explore-item__title-text title-text">${escapeHtml(item.title)}</span>`,
    `${pad}      </span>`,
    `${pad}      <span class="visually-hidden">（新窗口打开）</span>`,
    `${pad}  </a>`,
    renderExploreArt(item, index, `${pad}  `),
    `${pad}  <div`,
    `${pad}    class="explore-item__body"`,
    `${pad}    id="${anchor}-panel"`,
    `${pad}    role="region"`,
    `${pad}    aria-labelledby="${anchor}-head"`,
    `${pad}  >`,
    renderExplorePreview(item, index, `${pad}    `),
    `${pad}    <div class="explore-item__foot">`,
    `${pad}      <span class="explore-item__meta">${monthLabel(item.updated)}</span>`,
    `${pad}      <a`,
    `${pad}        class="ui-text-link explore-item__open"`,
    `${pad}        href="${escapeHtml(target)}"`,
    `${pad}        target="_blank"`,
    `${pad}        rel="noopener noreferrer"`,
    `${pad}      >${external ? '打开外部链接' : '进入探索页面'}<svg class="ui-icon ui-icon--sm" aria-hidden="true">`,
    `${pad}          <use href="#${external ? 'icon-arrow-up-right' : 'icon-arrow-right'}"></use></svg>`,
    `${pad}      <span class="visually-hidden">（新窗口打开）</span></a>`,
    `${pad}    </div>`,
    `${pad}  </div>`,
    `${pad}</article>`,
  ].join('\n');
}

function renderMoreLink(total, limit, href, unit, pad = '') {
  if (total <= limit) return '';
  return `${pad}<a class="ui-text-link section-more" href="${href}">查看全部 ${total} ${unit}<span aria-hidden="true">→</span></a>`;
}

{
  let source = read('index.html');
  source = replaceRegion(
    source,
    'posts',
    (indent) =>
      articles
        .slice(0, HOME_LIMITS.writing)
        .map((article) => renderPostCard(article, indent))
        .join('\n\n'),
    'index.html'
  );
  source = replaceRegion(
    source,
    'writing-more',
    (indent) => renderMoreLink(articles.length, HOME_LIMITS.writing, '/writing.html', '篇', indent),
    'index.html'
  );
  source = replaceRegion(
    source,
    'explore',
    (indent) =>
      explore
        .slice(0, HOME_LIMITS.explore)
        .map((item, index) => renderExploreItem(item, index, indent))
        .join('\n'),
    'index.html'
  );
  source = replaceRegion(
    source,
    'explore-more',
    (indent) => renderMoreLink(explore.length, HOME_LIMITS.explore, '/explore.html', '条', indent),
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
      repositories.repos
        .slice(0, HOME_LIMITS.projects)
        .map((repo, index) => renderProjectCard(repo, index, indent))
        .join('\n\n'),
    'index.html'
  );
  source = replaceRegion(
    source,
    'projects-more',
    (indent) =>
      renderMoreLink(repositories.repos.length, HOME_LIMITS.projects, '/projects.html', '个', indent),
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
 * `theme` decides which nav tab is current and `backHref` / `backLabel` set the
 * archive footer link; `layout: 'bare'` emits only the shared head plus the
 * supplied body (used by explore pages, which own their own page structure
 * instead of site chrome).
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
    layout = 'article',
  } = options;

  const navCurrent = (tab) =>
    tab === theme ? ' aria-current="location"' : '';

  const isBare = layout === 'bare';
  const main = isBare
    ? ''
    : layout === 'archive'
      ? `    <main id="content" class="ui-container page-main" tabindex="-1">
      <div class="archive-page">
        <header class="article-header archive-header">
${header}
        </header>
${body}
        <footer class="article-footer">
          <a href="${backHref}">← ${backLabel}</a>
          <span>持续更新</span>
        </footer>
      </div>
    </main>`
      : `    <main id="content" class="ui-container page-main" tabindex="-1">
      <article class="article">
        <header class="article-header">
${header}
        </header>
${toc}
        <div class="prose">
${body}
        </div>

        <footer class="article-footer">
          <span>持续更新</span>
        </footer>
      </article>
    </main>`;

  /* Bare explore pages keep the shared head (meta, theme, styles, scripts)
     but own their entire body structure: no site header, footer or sprite. */
  const pageContent = isBare
    ? body
    : `    <a class="skip-link" href="#content">跳到主要内容</a>

    <svg class="svg-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <symbol id="icon-brand" viewBox="0 0 24 24">
        <rect width="24" height="24" rx="5.5" fill="#101010" />
        <path
          d="M5.65 7.4h8.2l-8.2 9.2h8.2"
          fill="none"
          stroke="#ffffff"
          stroke-width="2.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle cx="17.75" cy="16.6" r="1.9" fill="#6aa9f0" />
      </symbol>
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
          <svg class="brand-mark" aria-hidden="true"><use href="#icon-brand"></use></svg>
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

${main}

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
    </footer>`;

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

    <link rel="icon" href="/assets/img/icon.svg" type="image/svg+xml" />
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
${pageContent}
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

for (const item of explore) {
  /* An explore page owns its own body and is rendered as a bare document:
     only the shared head (meta, theme, styles, scripts) is generated, with no
     site header, footer, sprite or article shell. Optional page.css/page.js
     next to the source are still linked automatically. */
  const assets = [
    exists(`${path.dirname(item.file)}/assets/page.css`)
      ? `\n    <link rel="stylesheet" href="${escapeHtml(item.href)}assets/page.css" />`
      : '',
  ].join('');
  const scripts = exists(`${path.dirname(item.file)}/assets/page.js`)
    ? `\n    <script src="${escapeHtml(item.href)}assets/page.js" defer></script>`
    : '';

  const page = renderShell({
    layout: 'bare',
    meta: renderExploreHeadMeta(item, '    '),
    jsonld: renderExploreJsonLd(item, '    '),
    body: indentBlock(item.pageHtml, '    '),
    extraAssets: assets,
  }).replace('  </body>', `${scripts}\n  </body>`);

  plan(item.file.replace(/page\.html$/, 'index.html'), page);
}

/* --------------------------------------------------------------- archives */

function collectFacets(items) {
  return normalizeFacets(items.flatMap((item) => item.facets || []));
}

function latestItemDate(items) {
  return items
    .map((item) => item.updated)
    .sort()
    .at(-1) || SITE_UPDATED;
}

function renderArchiveHeadMeta(archive, indent) {
  const pad = indent;
  const fullTitle = `${archive.title} · ${SITE_NAME}`;
  return [
    `${pad}<title>${escapeHtml(fullTitle)}</title>`,
    `${pad}<meta name="description" content="${escapeHtml(archive.description)}" />`,
    `${pad}<meta name="author" content="${SITE_NAME}" />`,
    `${pad}<link rel="canonical" href="${escapeHtml(archive.url)}" />`,
    `${pad}<meta name="robots" content="index, follow" />`,
    '',
    `${pad}<meta property="og:type" content="website" />`,
    `${pad}<meta property="og:site_name" content="${SITE_NAME}" />`,
    `${pad}<meta property="og:locale" content="zh_CN" />`,
    `${pad}<meta property="og:title" content="${escapeHtml(archive.title)}" />`,
    `${pad}<meta property="og:description" content="${escapeHtml(archive.description)}" />`,
    `${pad}<meta property="og:url" content="${escapeHtml(archive.url)}" />`,
    `${pad}<meta property="og:image" content="${OG_IMAGE}" />`,
    `${pad}<meta property="og:image:width" content="1200" />`,
    `${pad}<meta property="og:image:height" content="630" />`,
    `${pad}<meta property="og:image:alt" content="${OG_IMAGE_ALT}" />`,
    `${pad}<meta name="twitter:card" content="summary_large_image" />`,
    `${pad}<meta name="twitter:title" content="${escapeHtml(archive.title)}" />`,
    `${pad}<meta name="twitter:description" content="${escapeHtml(archive.description)}" />`,
    `${pad}<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `${pad}<meta name="twitter:image:alt" content="${OG_IMAGE_ALT}" />`,
  ].join('\n');
}

function renderArchiveJsonLd(archive, items, indent) {
  const pad = indent;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: archive.title,
    description: archive.description,
    url: archive.url,
    inLanguage: 'zh-CN',
    isPartOf: {
      '@type': 'WebSite',
      '@id': `${SITE}/`,
      name: SITE_NAME,
      url: `${SITE}/`,
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        url: item.url,
      })),
    },
  };
  const json = JSON.stringify(data, null, 2)
    .split('\n')
    .map((line) => `${pad}  ${line}`)
    .join('\n');
  return `${pad}<script type="application/ld+json">\n${json}\n${pad}</script>`;
}

function renderArchiveHeader(archive, indent) {
  const pad = indent;
  return [
    `${pad}<p class="ui-kicker" lang="en">${escapeHtml(archive.kicker)}</p>`,
    `${pad}<h1 id="archive-heading">${escapeHtml(archive.title)}</h1>`,
    `${pad}<p class="article-lede">`,
    `${pad}  ${escapeHtml(archive.lede)}`,
    `${pad}</p>`,
  ].join('\n');
}

function renderArchiveToolbar(archive, indent) {
  const pad = indent;
  const lines = [
    `${pad}<div class="archive-toolbar" data-archive-toolbar role="search" aria-label="筛选${escapeHtml(archive.title)}" hidden>`,
    `${pad}  <div class="archive-toolbar__row">`,
    `${pad}    <label class="archive-search" for="archive-search">`,
    `${pad}      <span class="ui-label">搜索</span>`,
    `${pad}      <input`,
    `${pad}        class="ui-input archive-search__input"`,
    `${pad}        id="archive-search"`,
    `${pad}        type="search"`,
    `${pad}        name="q"`,
    `${pad}        placeholder="${escapeXml(archive.placeholder)}"`,
    `${pad}        autocomplete="off"`,
    `${pad}        spellcheck="false"`,
    `${pad}        data-archive-search`,
    `${pad}      />`,
    `${pad}    </label>`,
  ];

  const selects = [];
  if (archive.languages.length) {
    selects.push(
      `${pad}      <label class="archive-field" for="archive-language">`,
      `${pad}        <span class="ui-label">语言</span>`,
      `${pad}        <select class="ui-select" id="archive-language" data-archive-language>`,
      `${pad}          <option value="">全部语言</option>`,
      ...archive.languages.map(
        (language) =>
          `${pad}          <option value="${escapeXml(language)}">${escapeHtml(language)}</option>`
      ),
      `${pad}        </select>`,
      `${pad}      </label>`
    );
  }
  if (archive.statuses.length) {
    selects.push(
      `${pad}      <label class="archive-field" for="archive-status">`,
      `${pad}        <span class="ui-label">状态</span>`,
      `${pad}        <select class="ui-select" id="archive-status" data-archive-status>`,
      `${pad}          <option value="">全部状态</option>`,
      ...archive.statuses.map(
        (status) =>
          `${pad}          <option value="${status.code}">${escapeHtml(status.label)}</option>`
      ),
      `${pad}        </select>`,
      `${pad}      </label>`
    );
  }
  if (selects.length) {
    lines.push(`${pad}    <div class="archive-selects">`, ...selects, `${pad}    </div>`);
  }
  lines.push(`${pad}  </div>`);

  if (archive.facets.length) {
    lines.push(
      `${pad}  <fieldset class="archive-fieldset">`,
      `${pad}    <legend class="ui-label">标签</legend>`,
      `${pad}    <div class="archive-chips" data-archive-facets>`,
      ...archive.facets.map(
        (facet) =>
          `${pad}      <button type="button" class="ui-chip archive-chip" data-facet="${escapeXml(facet)}" aria-pressed="false">${escapeHtml(facet)}</button>`
      ),
      `${pad}    </div>`,
      `${pad}  </fieldset>`
    );
  }

  lines.push(
    `${pad}  <div class="archive-toolbar__actions">`,
    `${pad}    <p class="archive-count" role="status" aria-live="polite" data-archive-count data-archive-total="${archive.items.length}" data-archive-unit="${escapeXml(archive.unit)}" data-archive-noun="${escapeXml(archive.noun)}">共 ${archive.items.length} ${escapeHtml(archive.unit)}${escapeHtml(archive.noun)}</p>`,
    `${pad}    <button type="button" class="ui-button archive-reset" data-archive-reset disabled>清除筛选</button>`,
    `${pad}  </div>`,
    `${pad}</div>`
  );
  return lines.join('\n');
}

function renderArchiveItem(item, index, indent) {
  const pad = indent;
  const isWriting = item.collection === 'notes';
  const isExplore = item.collection === 'explore';
  const label = isWriting ? item.category : item.tag || item.facets[0] || '探索';
  const meta = isWriting
    ? `${monthLabel(item.date)} · 约 ${item.minutes} 分钟`
    : `${monthLabel(item.updated)} · ${item.kicker}`;
  const cover = isWriting
    ? renderCover(item, `${pad}    `)
    : renderExploreCover(item, index, `${pad}    `);
  const href = isExplore ? exploreHref(item) : item.href;

  return [
    `${pad}<article class="archive-item" data-archive-item data-facets="${escapeXml(JSON.stringify(item.facets))}" data-search="${escapeXml(item.search)}">`,
    `${pad}  <a class="archive-item__link" href="${escapeHtml(href)}"${isExplore ? ' target="_blank" rel="noopener noreferrer"' : ''}>`,
    `${pad}    <div class="archive-item__body">`,
    `${pad}      <span class="ui-label">${escapeHtml(label)}</span>`,
    `${pad}      <h2 class="archive-item__title">${escapeHtml(item.title)}</h2>`,
    `${pad}      <span class="archive-item__excerpt">${escapeHtml(item.summary)}</span>`,
    `${pad}      <span class="archive-item__meta">${escapeHtml(meta)}</span>`,
    `${pad}    </div>`,
    cover,
    ...(isExplore ? [`${pad}    <span class="visually-hidden">（新窗口打开）</span>`] : []),
    `${pad}  </a>`,
    `${pad}</article>`,
  ].join('\n');
}

function renderArchiveBody(archive, indent) {
  const pad = indent;
  const itemsPad = `${pad}    `;
  const list =
    archive.key === 'projects'
      ? archive.items
          .map((repo, index) => renderProjectCard(repo, index, itemsPad, { filterable: true }))
          .join('\n\n')
      : archive.items
          .map((item, index) => renderArchiveItem(item, index, itemsPad))
          .join('\n\n');
  const listClass =
    archive.key === 'projects'
      ? 'project-grid'
      : archive.key === 'explore'
        ? 'archive-list archive-list--explore'
        : 'archive-list';

  return [
    `${pad}<section class="archive" data-archive="${archive.key}" aria-label="${escapeXml(archive.title)}">`,
    renderArchiveToolbar(archive, `${pad}  `),
    `${pad}  <p class="archive-empty" data-archive-empty hidden>没有匹配的结果。<button type="button" class="ui-text-link archive-empty__reset" data-archive-reset>清除全部筛选</button></p>`,
    `${pad}  <div class="${listClass}" data-archive-list>`,
    list,
    `${pad}  </div>`,
    `${pad}</section>`,
  ].join('\n');
}

{
  const repositoriesList = repositories.repos;
  const statusLabels = { active: '持续迭代', paused: '暂停维护', archived: '已归档' };
  const statuses = ['active', 'paused', 'archived']
    .filter((code) => repositoriesList.some((repo) => projectStatus(repo).code === code))
    .map((code) => ({ code, label: statusLabels[code] }));
  const languages = [
    ...new Set(repositoriesList.map((repo) => repo.language).filter(Boolean)),
  ];

  const archives = [
    {
      key: 'writing',
      file: 'writing.html',
      theme: 'writing',
      title: '全部文章',
      kicker: 'Notes & writing / Archive',
      lede: '记录项目实践、技术思考与学习过程。按标签筛选或搜索关键词，点击任意卡片进入独立页面阅读。',
      description: 'ziangdotz 的全部文章归档：按标签筛选与关键词搜索，查看写作列表。',
      url: `${SITE}/writing.html`,
      backHref: '/index.html#writing',
      backLabel: '返回首页 · 文章',
      unit: '篇',
      noun: '文章',
      placeholder: '搜索标题、摘要或标签…',
      items: articles,
      facets: collectFacets(articles),
      languages: [],
      statuses: [],
      lastmod: latestItemDate(articles),
    },
    {
      key: 'explore',
      file: 'explore.html',
      theme: 'explore',
      title: '全部探索',
      kicker: 'Explore & experiments / Archive',
      lede: '沿着好奇心的方向，记录正在尝试的想法与实验。按标签筛选或搜索，进入每个独立探索页查看过程。',
      description: 'ziangdotz 的全部探索归档：按标签筛选与关键词搜索，浏览实验与想法。',
      url: `${SITE}/explore.html`,
      backHref: '/index.html#explore',
      backLabel: '返回首页 · 探索',
      unit: '条',
      noun: '探索',
      placeholder: '搜索标题、摘要或标签…',
      items: explore,
      facets: collectFacets(explore),
      languages: [],
      statuses: [],
      lastmod: latestItemDate(explore),
    },
    {
      key: 'projects',
      file: 'projects.html',
      theme: 'projects',
      title: '全部项目',
      kicker: 'Selected projects / Archive',
      lede: '从问题出发，把想法变成作品。按语言、维护状态筛选或搜索仓库，了解每个公开项目的最新提交与活跃度。',
      description: 'ziangdotz 的全部公开项目归档：按语言、状态筛选与关键词搜索，查看仓库与提交活跃度。',
      url: `${SITE}/projects.html`,
      backHref: '/index.html#projects',
      backLabel: '返回首页 · 项目',
      unit: '个',
      noun: '项目',
      placeholder: '搜索仓库名、语言或主题…',
      items: repositoriesList,
      facets: collectFacets(
        repositoriesList.map((repo) => ({ facets: projectFacets(repo) }))
      ),
      languages,
      statuses,
      lastmod: repositories.fetched,
    },
  ];

  for (const archive of archives) {
    const jsonItems =
      archive.key === 'projects'
        ? archive.items.map((repo) => ({ name: repo.name, url: repo.url }))
        : archive.items.map((item) => ({ name: item.title, url: item.url }));
    const page = renderShell({
      theme: archive.theme,
      layout: 'archive',
      meta: renderArchiveHeadMeta(archive, '    '),
      jsonld: renderArchiveJsonLd(archive, jsonItems, '    '),
      header: renderArchiveHeader(archive, '          '),
      body: renderArchiveBody(archive, '        '),
      backHref: archive.backHref,
      backLabel: archive.backLabel,
    });
    plan(archive.file, page);
  }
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
    { loc: `${SITE}/writing.html`, lastmod: latestItemDate(articles) },
    { loc: `${SITE}/explore.html`, lastmod: latestItemDate(explore) },
    { loc: `${SITE}/projects.html`, lastmod: repositories.fetched },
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
