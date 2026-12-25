# 质量与测试策略

> 文档类型：Quality Strategy · 读者：维护者 / 评审者 / 贡献者 · 状态：生效中
>
> 事实来源：`tests/site.test.cjs`、`package.json`、`.github/workflows/`

本文件说明质量目标、自动化测试分层、按事故类型组织的检查清单、手动检查项与失败处理方式，帮助维护者在提交与发布前判断需要验证什么。

## 目录

1. [质量目标](#1-质量目标)
2. [测试运行方式与质量门](#2-测试运行方式与质量门)
3. [测试分层与覆盖范围](#3-测试分层与覆盖范围)
4. [按事故类型看检查清单](#4-按事故类型看检查清单)
5. [手动检查项（自动化覆盖不到）](#5-手动检查项自动化覆盖不到)
6. [浏览器基线与性能预算](#6-浏览器基线与性能预算)
7. [如何新增或修改测试](#7-如何新增或修改测试)
8. [失败处理速查](#8-失败处理速查)

## 1. 质量目标

这是一个内容驱动、持续部署的静态站点。质量策略的目标不是追求覆盖率数字，而是**按事故类型**防止以下问题进入发布：

- 页面链接、锚点、图标 sprite 或本地资源失效；
- 页面元信息、分享元数据、结构化数据、`sitemap.xml`、`feed.xml` 与源内容漂移；
- **共享页面与探索详情页的壳分叉**：共享页面（首页、404、文章、归档）的 header / footer / 主题引导脚本分叉；探索详情页不得混入全站 header / footer；
- 设计 token、级联层、对比度、触控目标与响应式规则被绕过；
- 筛选、主题、手风琴、标题滚动、贡献刷新等交互在真实环境中退化；
- 本地服务、代理、部署刷新流程或安全边界被破坏；
- 引入第三方资源、运行时依赖或隐私回归。

所有自动化检查集中在 `tests/site.test.cjs`，使用零依赖的 `node:test` 与 `node:assert/strict`。测试由 `node --test` 全部运行，包含按页面循环生成的页面级用例，具体数量以实际输出为准。

## 2. 测试运行方式与质量门

```bash
npm run build      # 先生成页面、归档页、sitemap、feed 与 _site/
npm test           # 运行全部检查（node --test）
npm run check:sync # 生成器幂等检查（改过生成逻辑 / 源数据后额外运行）
```

> 测试检查生成的 HTML 页面，而它们不提交到仓库；因此**必须先生成再测试**，全新检出直接运行 `npm test` 会缺少生成页面。

| 质量门 | 触发时机 | 执行内容 | 失败后果 |
| --- | --- | --- | --- |
| 本地自检 | 提交前 | `npm run build`、`npm test`、`npm run check:sync`、`git diff --check` | 不提交 / 不发起评审 |
| CI（`.github/workflows/ci.yml`） | push 到 `main`、所有 PR | Node 20 / 22 矩阵：`npm run build` → `npm test` → `npm run check:sync`，无 `npm install` | 阻断合并 |
| 部署（`.github/workflows/deploy.yml`） | push `main`、每 6 小时定时、`workflow_dispatch` | 刷新快照（失败仅 warning）→ `sync` → `build` → `test` → `check:sync` → 上传 artifact → 部署 Pages | 任何步骤失败都不发布 |

## 3. 测试分层与覆盖范围

| 层级 | 关注点 | 代表检查 |
| --- | --- | --- |
| 页面级契约（循环发现全部页面） | 链接与本地资源可解析、唯一 `h1`、唯一 `id`、`lang`、标题 / 描述长度、sprite 配对、导航锚点对应 | `local links and assets resolve`、`has one h1`、`every sprite reference has a symbol` 等 |
| 共享页面壳与元信息 | 共享页面 header / footer 一致、探索详情页不带全站 header / footer、全页主题引导脚本一致、sitemap 完整、OG / Twitter / canonical / JSON-LD、feed 与 front matter 一致 | `shared pages keep one header and footer while explore detail pages own their layout`、`sitemap lists real...`、`generated content matches...` |
| 内容与聚合契约 | front matter 与目录名一致、首页预览上限与「查看全部」、归档页条目完整性、facets / 搜索归一化、详情页无返回 label | `archive pages render every item...`、`facets unify...`、`detail pages have no archive back labels` |
| CSS 静态约束 | 级联层顺序与归属、`components` 不写死颜色、字号 / 行高 token、对比度、触控目标、响应式与覆盖关系 | `cascade layers...`、`component layer never hardcodes colors`、`color tokens...`、`responsive rules...` |
| 交互与运行时策略 | 归档筛选、主题切换、探索手风琴、Hero 聚光、贡献刷新、同源请求与无 `console` / URL 字面量 | `archive filtering enhances...`、`the theme toggle flips...`、`site only talks to its own origins` |
| 本地服务与运维流程 | `serve.cjs` 刷新接口防护、静态文件过滤、部署刷新无回写、快照格式与代理解析 | `local preview server guards...`、`deploy refreshes snapshots...` |
| 文档与仓库治理 | 正式文档元信息、相对链接、文档地图覆盖、ADR 头部、CHANGELOG 与 `.github/` 协作基线 | `documentation links, metadata and governance files stay consistent` |
| 安全与隐私 | 只允许本站白名单域名与运行时资源、`site.js` 无 URL 字面量、无第三方依赖 | `site only talks to its own origins`、`contribution refresh reads only same-origin resources` |

测试优先**发现式断言**（扫描 `pages/`、解析 HTML / front matter / CSS），新增页面或内容会自动纳入检查；只有必须固定的位置（如共享页面壳、目录路径）才写明确路径。

## 4. 按事故类型看检查清单

### 4.1 链接与路径失效

- 每页的本地 `href` / `src` 目标必须存在（相对路径按文件位置解析，根绝对路径按站点根解析；目录 URL 解析到 `index.html`）；
- 同页锚点 `#id` 必须当前页存在；跨页锚点必须在目标页存在；
- `404.html` 只允许根绝对路径或外部链接——它会在任意深度的未知 URL 下渲染；主按钮「返回首页」指向 `/`，次按钮「浏览文章」指向 `/#writing`；
- CSS 中 `url()` 指向的文件必须存在；
- `<use href="#icon-*">` 与 `<symbol>` 一一对应，没有未使用 symbol。

### 4.2 元信息与内容漂移

- 可索引页面必须带齐 og / twitter / canonical；404 不索引；
- 分享图真实存在，尺寸声明为 1200×630；
- 结构化数据合法：首页 `Person`、文章 `BlogPosting`、归档页 `CollectionPage`（含 `ItemList`，`numberOfItems` 与列表长度一致）；
- `sitemap.xml` 只列真实且可索引的页面（含三个根级归档页），所有可索引页面都在其中；`lastmod` 跟随条目与归档元数据；
- `feed.xml` 与每篇文章 front matter 一致；
- 探索页与 `page.html` front matter 一致（含可选 `tags:` 与外部 `link:`）；`link` 仅接受绝对 `http(s)` URL（`normalizeExternalLink` 拒绝相对路径与 `javascript:` 等协议），`exploreHref(item)` 有外链时返回外链、否则返回本地页面路径；首页探索手风琴条目为目录前 5 条并按序排列；
- 首页预览上限：文章 ≤4、项目 ≤4、探索 ≤5；仅当集合总数超过上限时才在对应区块右侧、说明文字之上生成指向 `/writing.html` / `/projects.html` / `/explore.html` 的「查看全部 N … →」链接；链接使用 `--fs-xs` / `--lh-label` 且不撑高标题行；
- 归档页：三个根级页面复用共享 chrome / sprite / 主题引导，各自导航只有一个 `aria-current="location"` 且不依赖 `data-section`；文章归档列出全部条目并链接各独立页（同标签页）、内联封面为 `currentColor` SVG（`160×90` 或文章 `4:3` 的 `120×90`）；探索归档按顺序列出全部条目并链接各独立页或 `link:` 外链、内联封面为 `currentColor` SVG（`160×90`），复用首页探索的 `EXPLORE_MOTIFS` 两组精炼细线（网站 / 桌面工具，含细线图标、胶囊按钮、卡片、图表与控件，统一 8px 基准间距），并按 `vector-effect: non-scaling-stroke` 与首页窄栏/展开预览统一屏幕线宽（默认 0.9px、标题 1.6px、代码 1.4px），放大到约 330px 宽也不变粗，线条颜色统一为 `--ink-3`；用 `.archive-list--explore` 三列画廊网格（≤960px 两列、≤480px 单列，封面在上、文案在下），每张卡为 `<a target="_blank" rel="noopener noreferrer">` 并带 `.visually-hidden`「（新窗口打开）」；项目归档复用 `project-grid` 列出全部仓库并带语言、状态、topics facets 与搜索索引；工具栏源码带 `hidden`、`role="search"` 与 `aria-label`，卡片源码不带 `hidden`，空状态与清除按钮初始隐藏/禁用；
- 详情页不含返回归档的 label：文章详情页不再生成 `← 返回全部文章`（footer 仅保留「持续更新」）；探索详情页独立布局不注入返回链接，模板与现有页面也不要求 footer；归档页仍保留指向对应首页锚点的返回入口（`/index.html#writing` 等）；
- facets 与搜索归一化：`normalizeFacets` 去空白/空值/不区分大小写去重并保留顺序；文章 facets = `category + tags`，探索 facets = `tag + tags`；`normalizeSearch` 把目录名、摘要、分类/标签、眉题拼成小写空白折叠索引；
- 归档筛选增强：`site.js` 的 `initArchiveFilters()` 初始化后才显示工具栏，卡片原地按 `hidden` 筛选；标签多选 OR、搜索词按空白拆分 AND、项目语言与状态精确匹配并全部 AND 组合；结果计数、空状态、清除按钮与 `aria-pressed` 同步；状态用 `history.replaceState` 同步到 URL 的 `q` / `tag` / `lang` / `status`，并从 URL 恢复（标签用 `getAll('tag')`）；脚本保持 IIFE、无 `console`、无 `http(s)://` 字面量；
- 首页贡献卡与 `assets/data/contributions.json` 一致（格子层级、日期窗口、统计与无障碍文本）；每格带 `data-date` / `data-count` 与原生 `title` 回退，`site.js` 的 `setupContributionTooltip()` 在悬停 / 触屏按下时显示 `--ink` / `--bg` 的 `.contrib-tooltip`（含边缘钳制、顶部翻下、离开 / 外部点击 / `Escape` / 滚动 / 缩放隐藏、刷新重绘同步），增强后移除 `title` 防双提示，`forced-colors` 使用 `Canvas` / `CanvasText`；
- 贡献卡刷新按钮可访问（`type="button"`、`aria-label` / `title`、初始 `hidden`、`#icon-refresh` 图标、`role="status"` 状态区与各重绘节点齐全）；
- 贡献卡刷新只走同源：`site.js` 不含任何 `http(s)://` 字面量，本地判断基于回环主机名白名单，请求 `/__refresh`（`POST`）与相对路径 `assets/data/contributions.json`、`assets/data/repos.json`（均 `no-store`）；刷新时 `updated` 注记切换为 `updating…`，成功后显示精确到秒的本地时间 `updated YYYY.MM.DD HH:MM:SS`，失败恢复原注记，状态区不再重复「已刷新：日期」；同一刷新同时重绘贡献卡与项目卡最新 commit 链接（`applySnapshots()`）；
- 本地服务 `scripts/serve.cjs`：仅绑定 `127.0.0.1`、`STEPS` 顺序为 `contributions → repos → sync → build`、`POST /__refresh` 拒绝非 POST（405）/跨源与 DNS 重绑定（403）/并发（409），成功 200、步骤失败 502、异常 500；静态服务隐藏 dotfile 与 `node_modules`、拒绝路径穿越，支持目录重定向与 `HEAD`；
- 定时/每次部署工作流：`deploy.yml` 在 push / `workflow_dispatch` / `schedule`（每 6 小时）时都先刷新贡献与仓库快照（失败仅输出 `::warning` 并保留快照），再 `sync` → `build` → `test` → `check:sync` → 上传；`permissions` 仅 `contents: read`、不执行 `git push|commit|add`；仓库刷新使用运行时只读 `GITHUB_TOKEN` 提升 API 配额；步骤顺序为刷新贡献 → 刷新仓库 → sync → build → test → check:sync → 上传；
- 仓库快照与最新 commit：`assets/data/repos.json` 的 `commit` 只能是 40 位十六进制 SHA 或空串；有编号的项目卡必须在描述行显示其 7 位短编号并链接到 `<repo.url>/commit/<sha>`（`target="_blank"`、`rel="noopener noreferrer"`、`.visually-hidden`「（新窗口打开）」），且该链接不得嵌套在仓库名链接 `.project-item__link` 内；`repos.cjs` 的 `parseCommit` 拒绝空历史、非 JSON 与短 SHA，`parse()` 初始不带编号；
- 快照抓取代理：`scripts/lib/http.cjs` 的 `resolveProxy` 让显式 `HTTPS_PROXY` / `ALL_PROXY` 优先，未设置时回退到系统手动代理（Windows `Internet Settings`、macOS `scutil --proxy`）；`contributions.cjs` 与 `repos.cjs` 共用该客户端；
- 探索详情页独立布局：生成后仅保留共享 `<head>`（meta、主题引导、CSS、`site.js`、可选 `page.css` / `page.js`），`<body>` 结构完全由 `page.html` 决定，不含全站 header / footer / sprite / 返回链接；模板自带 `<main id="content">`、唯一 `<h1>`、`.prose` 与 skip link 作为推荐起点（可完全重写），不含返回 label 或页内 footer；测试不再要求探索详情页共享全站 header/footer，但仍校验其元信息、唯一 `h1` / `id`、本地链接与主题引导；
- `scripts/sync.cjs --check`：首页文章卡片、探索手风琴、项目卡片、贡献卡、三个归档页、sitemap、feed、页面元信息与源数据逐文件一致（比对各生成物，不写文件、不联网）。

### 4.3 布局与结构漂移

- 每页一个 `h1`、`id` 唯一、`lang="zh-CN"`；
- 导航 `data-section` 与区块 `id` 对应，恰好一个 `aria-current="location"`；
- 共享页面（首页、404、文章与归档）`<header>` / `<footer>` 归一化后逐字一致；探索详情页为独立布局，不得包含全站 `.site-header` / `.site-footer`，其 body 结构由 `page.html` 自行决定且模板默认不含页内 footer / 返回 label（作者如需要可自行编写）；
- 页头品牌只保留 28px 图标（内联 SVG `#icon-brand`：圆角深底、白色闪电 Z、右下角蓝点），不再有文字品牌名；链接可访问名由 `aria-label` 提供；
- 主题引导脚本各页逐字一致，在样式表之前执行；`site.js` 带 `defer`；
- Hero 只暴露一个 GitHub 入口（贡献卡底部），站内导航只由顶部 tabs 承担，避免同目的地链接重复播报；Hero 左侧是纯标题面板，不含按钮；
- 中英两行共用 `.hero-line`：在扣除右侧贡献卡后的左列内水平居中（`.hero` 与 `.hero-spotlight__inner` 均为 `column-gap: 0`，左列占 `1.3fr / 2fr = 65%`），两行同字号、同字距、同基线；前缀预留 `5em` 等宽盒并右对齐，使两行行盒等宽、名字起点一致；前缀与名字之间只有一个自然空格；窄屏逐级降字号（≤400px `--fs-2xl`、≤330px `--fs-xl`）而不是裁切；
- Hero 聚光层仅装饰：不含标题、`aria-hidden`、触屏与减少动效下隐藏，`h1` 始终唯一；
- 聚光反色层覆盖整个 Hero（`z-index: 2`），贡献卡压在它之上（`z-index: 3`），保证胶囊滑到卡片下方时面板仍是焦点；
- 聚光形状是 6 点拖尾 + 双半圆扫掠的 `polygon` 液态胶囊，不是固定圆；`requestAnimationFrame` 驱动，离场按最后位移方向缓出收缩；
- 反色层必须重绘一份同框同行的反转纹理（`.hero-pattern--inverted`），胶囊内部不能是纯色填充；
- 背景纹理必须是 MiMo 式的稀疏网格：字距 `.3em`、行距 `--lh-lede`、每段名字独立 `<b>` 且带 `.6em` 间隔，不能用 ` · ` 分隔符拼成一串；
- 纹理上叠一层独立 `.hero-veil`（`position: absolute; inset: 0; z-index: 1; pointer-events: none`）做径向雾化：`radial-gradient(62% 50% at var(--hero-veil-center), color-mix(in srgb, var(--bg) 88%, transparent) 0%, color-mix(in srgb, var(--bg) 42%, transparent) 58%, transparent 100%)`；`--hero-veil-center` 在桌面为 `32.5% 50%`（左列中心）、≤960px 为 `50% 110px`（堆叠文案块中心）；它必须与 `.hero-pattern` 并列而不是 `::after`，起点必须带透明度（禁止不透明起点），反色层内用 `var(--ink)`；
- 文章封面必须是内联 SVG（`currentColor`、无硬编码颜色、`aria-hidden`），不得引用图片文件；图案由 slug 哈希决定，≤480px 改为满宽横幅；
- 封面比例只能来自 `COVER_RATIOS`（`16:9` → `0 0 160 90`、`4:3` → `0 0 120 90`），`data-cover` 必须与 viewBox 和 CSS `aspect-ratio` 三者一致；
- 文章列表是单列网格（`.post-list`），桌面端文案在左、封面在右（DOM 顺序仍是文案在前，保证可访问名以标题开头）；仅 ≤480px 用 `order: -1` 把封面提到视觉最上方；
- 归档文章沿用 `.archive-list` 单列行卡片语言（`.archive-item__link` 文案左 / 封面右，≤480px 单列且封面在下）；探索归档用 `.archive-list--explore` 三列画廊卡片（`repeat(3, minmax(0, 1fr))`，≤960px 两列、≤480px 单列），每张卡纵向排布、`post-item__cover` 封面在上（`order: -1`，铺满卡宽 `16:9`）、文案与元信息在下且元信息贴底；两类归档均为 `.archive-item` / `.archive-item__body`（`div` 包裹 `h2`）。归档工具栏是 `.ui-card` 风格面板（`--surface`、`--border`、`--radius-md`、`--shadow-card`），`role="search"` 带 `aria-label`，筛选 chip 用 `.ui-chip.archive-chip` 以 `aria-pressed` 表示选中，`button.ui-text-link.archive-empty__reset` 复用文字链接并重置原生按钮外观；项目归档复用 `.project-grid` 两列网格与 `.project-item` 卡片；
- 项目卡片必须来自 `assets/data/repos.json` 快照，一行对应一个仓库；只收录公开、非 fork 的仓库；首页只生成前 4 个，完整列表在 `projects.html`；
- 探索区必须是横向手风琴：激活项 `flex: 4`、其余 `flex: 1`，只动画布局属性 `flex`（外加描边/底色与标题字号、字距过渡）；≤960px 转纵向堆叠；
- 探索卡片必须自带 `<a>` 头部（`aria-expanded` + `aria-controls`）与 `role="region"` 正文，不得再拆出独立预览面板；头部与底部入口必须是 `target="_blank" rel="noopener noreferrer"` 并带 `.visually-hidden`「（新窗口打开）」，目标取 `exploreHref(item)`（外部 `link:` 优先，否则本地 `index.html`）；卡片非链接区域点击由脚本 `window.open(head.href, '_blank', 'noopener,noreferrer')` 跟随同一目标；悬停 / 键盘焦点只展开预览，不拦截点击，无 JS 时原生链接仍在新标签页打开；
- 收起卡必须有极简的网站 / 桌面工具线条插画（`.explore-item__art`，`640×460` 宽幅画布内联 SVG、`preserveAspectRatio="xMinYMid slice"` 在窄栏里只露出同一画布左侧一部分以保持原窄显示效果而不是把整张线框压缩进去、`currentColor` 细线 `stroke-width: 0.9`、`aria-hidden`、两组母题由 `exploreMotif(item)` 按条目在完整探索列表中的固定位置选定，首页 / 展开 / 归档一致；每组由数十个精炼细线图元组成，含细线图标、胶囊按钮、卡片、图表、输入框、滑块与开关，统一按 8px 基准间距对齐），**不再有**底部展开箭头 `.explore-item__cue`；探索归档封面 `.archive-list--explore .post-item__cover` 复用同一组 `EXPLORE_MOTIFS` 宽版线条（`160×90`），三处（窄栏/展开预览/归档封面）统一 `vector-effect: non-scaling-stroke`，屏幕线宽保持默认 0.9px（标题 1.6px、代码 1.4px）而不随 viewBox 缩放变粗；卡片内不渲染 `.explore-item__summary`、`.explore-item__kicker`、`.explore-item__outline` 等介绍文案；展开时线条插画退场，正文直接显示 `.explore-item__preview`（`data-explore-preview="mock"`、`aria-hidden`、`640×460` 内联 SVG，内容为收起态同一画布、同一坐标的**完整画面**，按卡片宽度补全右侧内容）作为大模拟页面预览，替代未来工作流的真实截图；桌面端预览 `flex: 1 1 0` 占满剩余高度（约 325px 高、452px 宽），≤960px 堆叠时 `flex: 0 0 auto`、`width: 100%`、`max-width: 520px`、`aspect-ratio: 640 / 460`；`--surface-2` 底与 `--border` 描边、`opacity`/`transform` 过渡，后续替换真实预览时保留同一容器与 `data-explore-preview` 钩子；展开后的底部 `.explore-item__open` 只保留单个箭头图标（`进入探索页面 →` / `打开外部链接 ↗`），图标后不得出现重复的字面量 `>`；
- 探索卡标题必须单行：`white-space: nowrap` + `overflow: hidden`，禁止 `-webkit-line-clamp` 多行截断；溢出时由内层 `.title-text` 横向滚动；
- 项目卡仓库名必须与探索标题共用同一套机制（`.title-text` + `title-scroll`），禁止 `overflow-wrap: anywhere` 之类中途断词；
- 单行标题必须 `align-self: stretch`，否则收缩到内容宽度后溢出无法测量；滚动距离与时长的 CSS 变量必须由脚本测量写入，不得写死；
- 悬停下划线必须加在内层 `.title-text`，加在裁剪的外层会被切断；
- ≤960px 堆叠布局下探索区标题恢复 `white-space: normal` 换行，且必须关掉滚动动画；
- `prefers-reduced-motion` 下标题滚动必须降级为 `overflow-x: auto` 手动滚动；
- hover 展开必须用 `pointermove` 触发，禁止 `pointerenter`；`pointerType` 只接受 `mouse` / `pen` 且 `buttons === 0`；头部保持原生 `target="_blank"` 链接（不得 `preventDefault`），点击直接在新标签页打开；
- 项目行必须是左右两栏的卡片：左栏文字、右栏无边框无底色的开放式提交统计面板（`padding: 0`），两栏 `align-items: stretch` 保持等高；项目网格两列，≤960px 单列；卡片内左右两栏只在 ≤480px 才改为上下堆叠；
- 提交 sparkline 必须由快照的 `weekly` 周桶绘制：一条路径对应一个周桶、按仓库自身峰值缩放、0 提交时整块省略，不得画假数据；
- 项目卡描述行显示对应仓库最新 commit 的 7 位短编号并链接到 GitHub commit 页（`.project-commit`，新窗口、`rel="noopener noreferrer"`、带视觉隐藏提示，颜色用 `--accent`，悬停 `--accent-hover` + 下划线）；没有 commit 编号时才用真实事实拼一句（语言 / 许可 / 活跃度），不得写「暂无描述」这类填充文案；
- 项目卡结构与刷新同步：`<article class="project-item" data-repo="…">` → `.project-item__inner` 两栏网格（`minmax(0, 1fr) clamp(200px, 42%, 260px)`），仓库名链接 `.project-item__link` 只包标题，提交链接独立在描述行；本地刷新与线上读取快照都会按 `data-repo` 重绘描述行与提交链接；
- 指针进入 Hero 时整块 `perspective(1200px) rotateX(-2.5deg)` 前倾，离开复位；`prefers-reduced-motion` 下不参与。

### 4.4 样式系统分叉

- 调色板只用 `light-dark()`，不出现 `prefers-color-scheme: dark` 的第二套变量；
- `@layer` 顺序固定，六个层各出现一次；`components` 层不得出现 `#hex` 或 `rgb()` 字面量；
- 字号、行高不得绕过 token 阶梯（`0.88em` 仅用于行内代码相对字号）；
- 颜色对比度契约：正文 ≥7:1、次要/元信息/accent ≥4.5:1、边框 1.3–1.6:1，浅色深色都算；
- 字体 ≤80 KB，`unicode-range` 覆盖页面实际用到的拉丁字符；
- 粗指针设备下有 ≥44px 触控目标规则；
- `site.js` 是 IIFE，不输出 console；
- `components` 层新增的 `.ui-input` / `.ui-select` 只引用 token，不写死颜色；归档筛选控件与 chip 在粗指针下 `min-height: 44px`，≤720px 工具栏纵向排布（单独搜索框恢复整行），≤960px 探索画廊两列、≤480px 归档行卡片与探索画廊改单列；
- 贡献卡刷新按钮 `hidden` 起步，`aria-busy` 旋转动画在 `prefers-reduced-motion` 下由全局规则停用；`forced-colors` 下按钮描边、注记状态色与错误提示改用 `CanvasText`；粗指针设备下 `.ui-icon-button` 为 44×44。

### 4.5 第三方与隐私

- 站点文件里不出现非白名单域名；
- 运行时 `src` / `href` 不得指向第三方主机（`ziangdotz.github.io` 与 `github.com` 链接除外）；
- 页面不加载第三方脚本、字体、统计或 Cookie；`page.html` 的 `link:` 可配置作者指定的外部跳转，但生成的所有外部 `<a href="https?://…">` 必须带 `target="_blank"` 与含 `noopener` / `noreferrer` 的 `rel`，测试会逐页拦截缺失保护的链接；外部链接只用于用户主动点击，不进入运行时资源加载。详见 [`security.md`](security.md)。

### 4.6 文档与仓库治理

`documentation links, metadata and governance files stay consistent` 检查以下契约：

- 文档单 H1；正式文档（>200 行）带 `## 目录`；相对链接（剥除围栏与行内代码后）目标文件或目录真实存在，覆盖 `docs/`、`README.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md`、`SECURITY.md`、`CHANGELOG.md`；
- 同文件与跨文件标题锚点可解析（按 GitHub 标题 slug 规则）；文档中引用的 `npm run <script>` 命令必须存在于 `package.json`；
- `docs/**` 正式文档（ADR 记录与模板除外）带 `文档类型 / 读者 / 状态` 元信息行与 `事实来源` 行；ADR 带状态与日期；`docs/README.md` 覆盖全部正式专题文档与标准；
- `CHANGELOG.md` 含 `Unreleased` 段；根目录协作入口与 `.github/` 的 PR 模板、Issue 表单、CODEOWNERS、Dependabot 配置存在；`package.json` 保持 `private: true` 与 `license: "UNLICENSED"`；
- 文档与入口 Markdown 不含行尾空白，避免 `git diff --check` 失败；
- 该检查不校验外部链接可访问性，也不替代人工评审文档是否与实现一致。

## 5. 手动检查项（自动化覆盖不到）

发版前或修改 UI / 运维流程后值得人工过一遍：

1. **主题**：深浅主题各看一遍首页与一篇文章，确认 `light-dark()` 生效，首屏无明显闪烁；Shift + 点击主题按钮恢复跟随系统并删除 `site-theme`。
2. **键盘**：Tab 走一遍 skip link → 导航 → 主题切换 → 文章卡片 → 正文链接，焦点环可见且不被裁剪；探索手风琴方向键 / Home / End / Escape 可用。
3. **窄屏**：≤400px 看导航横向滚动与页脚换行；≤480px 查看文章 / 项目 / 探索归档卡片单列排布与封面顺序。
4. **强制颜色**：Windows 高对比度模式下卡片与按钮边框仍可见。
5. **贡献刷新**：本地 `npm run serve` 后点击刷新按钮，确认注记先变为 `updating…`，完成后显示 `updated YYYY.MM.DD HH:MM:SS`、拼格更新，项目卡最新 commit 链接同步更新且可在新窗口打开；断网再点一次确认注记恢复原值、状态区提示出错且快照未被破坏。
6. **归档与筛选**：分别打开 `/writing.html`、`/explore.html`、`/projects.html`：桌面与 ≤480px 下检查工具栏、卡片、空结果与清除筛选焦点；刷新带 `?q=…&tag=…&lang=…&status=…` 的 URL 确认筛选恢复；禁用 JS 后确认工具栏隐藏但全部卡片仍可直接打开。
7. **404**：访问随机不存在路径，确认样式与脚本完整、按钮「返回首页」/「浏览文章」目标正确。
8. **无 JS 降级**：禁用 JavaScript 检查首页、文章页、归档页内容可读、导航可用、主题跟随系统。
9. **探索点击与独立页**：首页探索卡片头部、底部入口与卡片空白 / 纹样区点击均打开新标签页；卡片内没有摘要/介绍文字，收起态底部没有 `>` 箭头；收起卡显示只露出左侧一部分的网站 / 桌面工具线条插画（线条细且不凌乱，`xMinYMid slice` 裁切而非压缩），悬停或键盘焦点展开后该位置转为大模拟页面预览（`.explore-item__preview`，约占 325px 高，无溢出），底部入口只显示单个箭头（如 `进入探索页面 →`，不能是 `→ >`）；配置 `link:` 后新标签页直接打开外部 URL，且所有外部链接带 `rel="noopener noreferrer"` 与新窗口提示；打开本地探索详情页确认无全站 header/footer 且页面自带布局、`h1`、可选 `page.css` / `page.js` 生效。
10. **发布后**：按 [`operations.md`](operations.md) 的发布后自检路径逐一确认。

## 6. 浏览器基线与性能预算

- **浏览器基线**：需要 2024 年之后的引擎（`color-scheme`、`light-dark()`、CSS `@layer`、`color-mix()`、`:has()`）；更旧浏览器退化为白底黑字，内容仍可读。
- **字体预算**：`assets/fonts/InterVariable.woff2` ≤80 KB（当前约 72 KB）；中文走系统字体。
- **运行时预算**：无第三方运行时资源，无框架 / 打包器；唯一共享脚本 `site.js` 与样式表 `style.css` 保持单文件并通过测试约束增长。
- **性能原则**：静态 HTML 预渲染；封面 / 图标为内联 SVG 或本地资源；Hero 聚光与标题滚动使用 `requestAnimationFrame` / CSS 动画并尊重减少动效；离屏动画暂停。

## 7. 如何新增或修改测试

1. 在 `tests/site.test.cjs` 中优先通过扫描 / 解析产物或源文件断言契约，避免硬编码当前条目数量（除非契约本身是固定上限）。
2. 改动首次失败时，先判断是实现回归还是文档 / 测试过期；**不要简单放宽阈值或删除断言**来让测试变绿。
3. 涉及生成器时同时运行 `npm run check:sync`，确保幂等。
4. 修改测试覆盖范围或手动检查项后，同步更新本文件与 [`design-system.md`](design-system.md) 中对应契约。
5. 修改文档或仓库协作文件后同样运行 `npm test`；文档测试只约束链接、元信息、索引与基线文件存在，不替代内容准确性评审。

## 8. 失败处理速查

| 失败 | 处理 |
| --- | --- |
| `generated content matches the article metadata` | 本地运行 `npm run build`（或 `npm run sync`）重新渲染后复测；CI 上先检查 build 步骤是否成功 |
| `homepage hero shows a GitHub contribution card ...` | 运行 `npm run contributions` 刷新 `assets/data/contributions.json`，再 `npm run build`；只提交快照，不提交生成的 HTML（部署时会自动抓取新数据并直接部署，不改仓库快照） |
| `homepage previews the first four repositories as project cards` / `repository snapshots carry each latest commit id` | 运行 `npm run repos` 刷新 `assets/data/repos.json`（含各仓库最新 commit SHA），再 `npm run build`；只提交快照；首页只展示前 4 个仓库，完整列表在 `projects.html` |
| `homepage caps previews and links to archives only when truncated` / `archive pages render every item behind the homepage previews` | 运行 `npm run sync` 重新生成首页 sync 区间与三个归档页；不要手改生成结果 |
| `article front matter and feed agree` | 检查文章 front matter；`feed.xml` 由 build 生成，不要手改 |
| `color tokens meet the documented contrast contract` | 调整 token 颜色，不要放宽阈值；同步更新 `docs/design-system.md` 的数值表 |
| `cascade layers ...` / `component layer never hardcodes colors` | 把规则放回正确的 `@layer`，颜色改用 `var(--*)` |
| `404.html only uses root-absolute ...` | 把相对路径改为 `/` 开头 |
| `the font subset covers ...` | 按 `docs/operations.md` 重新生成字体子集 |
| `shared pages keep one header and footer while explore detail pages own their layout` | 共享页面应修改 `renderShell()` 后 `npm run sync`；探索详情页的结构来自 `page.html`，检查是否误加了全站 header/footer 或漏掉唯一 `h1` |
| `local preview server guards ...` | 检查 `scripts/serve.cjs` 的绑定地址、同源校验、方法 / 并发限制与路径过滤，不要削弱安全断言 |
| `deploy refreshes snapshots ...` | 检查 `deploy.yml` 权限、触发条件、刷新步骤顺序、`GITHUB_TOKEN` 只读注入与无 `git push/commit/add` 约束 |
| `documentation links, metadata and governance files stay consistent` | 修复测试输出的具体路径 / 缺失字段 / 断链 / 标题锚点 / 缺失 npm script / 缺失目录或治理文件；新增正式文档需加入 `docs/README.md` 索引补全元信息，不要删除检查或放宽正则 |
| 任意页面链接测试失败 | 检查目标文件是否存在、路径是否应根绝对、锚点 `id` 是否拼写正确、`%26` / 中文编码是否经 `urlSegment()` 生成 |
