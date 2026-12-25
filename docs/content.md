# 内容维护指南

> 文档类型：Guide + Reference · 读者：内容作者 / 维护者 · 状态：生效中
>
> 事实来源：`scripts/lib/articles.cjs`、`scripts/sync.cjs`、`scripts/new.cjs`、`scripts/contributions.cjs`、`scripts/repos.cjs`、`templates/`、`pages/**/正文.md` 与 `page.html`

本指南说明两类内容（文章与探索页）的目录约定、front matter 字段、Markdown 支持范围、派生到首页与归档页的规则，以及 GitHub 数据快照的字段契约。新增或修改内容前请先阅读第 6 节与第 11 节检查清单。探索详情页为何采用独立布局见 [ADR 0004](decisions/0004-explore-bare-layout.md)。

## 目录

1. [内容模型](#1-内容模型)
2. [目录、文件与命名](#2-目录文件与命名)
3. [目录结构示例](#3-目录结构示例)
4. [新增文章](#4-新增文章)
5. [新增探索页](#5-新增探索页)
6. [Front matter 契约](#6-front-matter-契约)
7. [Markdown 支持范围](#7-markdown-支持范围)
8. [派生内容与首页区块](#8-派生内容与首页区块)
9. [哪些是源文件，哪些是产物](#9-哪些是源文件哪些是产物)
10. [共享布局、归档与规划](#10-共享布局归档与规划)
11. [编辑与发布检查清单](#11-编辑与发布检查清单)
12. [数据快照契约](#12-数据快照契约)

## 1. 内容模型

站点有两类内容集合，均位于 `pages/` 下，**一个内容项一个目录，目录名即标题**：

| 集合 | 目录 | 源文件 | 入口 URL | 首页预览上限 |
| --- | --- | --- | --- | --- |
| 文章 | `pages/notes&writing/` | 固定 `正文.md`（Markdown + front matter） | `/pages/notes&writing/<标题>/` | 4 篇 |
| 探索 | `pages/explore&experiments/` | 固定 `page.html`（自定义整页 body + front matter） | `/pages/explore&experiments/<标题>/` | 5 条 |
| 项目 | 无独立内容目录 | `assets/data/repos.json`（由 `npm run repos` 抓取的公开仓库快照） | 仓库 GitHub 链接 / 卡片 | 4 个 |

项目没有 per-repo 详情页（见第 10 节规划）；项目归档页 `projects.html` 直接列出全部快照仓库。

## 2. 目录、文件与命名

| 对象 | 约定 | 示例 |
| --- | --- | --- |
| 内容目录 | 目录名 = 标题（front matter `title` 必须完全一致），可含中文、空格、`&`、`：`；不得含 `< > : " / \ \| ? *`，不得以点或空格结尾 | `pages/notes&writing/一套能撑住深浅色的设计变量/` |
| 文章源文件 | 固定 `正文.md`，front matter 在首行 | `正文.md` |
| 探索源文件 | 固定 `page.html`，写自定义整页 body 结构与 front matter；不再强制共享全站 header/footer | `page.html` |
| 生成页面 | 固定 `index.html`，与源文件同目录；不提交、不手改 | `index.html` |
| 页面私有资源 | item 目录下 `assets/`；固定名 `page.css` / `page.js` 会自动引入 | `assets/page.css`、`assets/page.js` |
| 内容图片 | item 目录下 `img/`，小写 kebab-case，不带空格与中文 | `img/cover.svg` |
| 站点级图片 / 图标 | `assets/img/`，小写 kebab-case | `assets/img/og-image.png` |
| 全局样式 / 脚本 | 单文件：`assets/css/style.css`、`assets/js/site.js` | — |
| 数据快照 | `assets/data/<来源>.json`，由同名脚本刷新 | `assets/data/repos.json` |

目录名即 URL 段：`/pages/notes&writing/<标题>/`。中文与 `&` 合法，链接生成时 `&` 显式写作 `%26`，浏览器解码后仍能定位 `&` 目录；不要手写编码，统一通过 `scripts/lib/articles.cjs` 的 `urlSegment()` / `pageUrl()`。

目录职责完整边界见 [`standards/repository.md`](standards/repository.md)。

## 3. 目录结构示例

```text
pages/
  notes&writing/
    一套能撑住深浅色的设计变量/
      正文.md                 ← 编辑此文件（Markdown）
      img/                    ← 封面与正文插图
      index.html              ← 生成产物，不要手改
  explore&experiments/
    鹈鹕自行车：模型对比/
      page.html               ← 编辑此文件（独立页面结构）
      assets/page.css         ← 可选，自动引入
      assets/page.js          ← 可选，自动引入
      img/                    ← 页面私有图片
      index.html              ← 生成产物，不要手改
```

## 4. 新增文章

```bash
npm run new -- --title "文章标题" --summary "一句话摘要" --category "工程取舍" --tags "架构, 取舍" --minutes 6 --kicker "Engineering / notes"
```

只有 `--title` 必填；其余字段有默认值，生成后可直接编辑 `正文.md` 顶部 front matter。示例为单行命令，PowerShell、Bash 与 CI 均可直接运行；在 POSIX shell 中需要换行时用行尾 `\` 续行（不要把续行反斜杠留在正文或其他 Markdown 文档中）。

命令会：

1. 校验标题可作目录名且目录不存在（存在时拒绝覆盖）；
2. 读取 `templates/article.md`，替换 front matter 字段，写入 `pages/notes&writing/<标题>/正文.md`，并创建 `img/`；
3. 本地运行一次 `sync`，生成页面与派生内容以便立即预览。

之后编辑 `正文.md`，提交并推送即可；GitHub Actions 会在部署前重新渲染。生成结果（`pages/**/index.html` 等）是构建产物，不提交。

本地预览：

```bash
npm run sync     # 只渲染
npm run build    # 渲染并收集到 _site/
npm run serve    # http://127.0.0.1:8000/
```

## 5. 新增探索页

```bash
npm run new -- --title "探索标题" --explore --summary "一句话摘要" --kicker "Explore / topic" --tag 实验
```

命令读取 `templates/explore.html` 生成 `page.html`（**自定义整页 body**，不是旧版片段格式），并创建 `assets/` 与 `img/`；模板正文里的 `{{title}}`、`{{summary}}`、`{{kicker}}`、`{{tag}}`、`{{dateText}}` 等占位符会由 `npm run new` 自动替换成创建参数，随后可直接改写。命令同样为单行，跨 PowerShell / Bash 可用。

探索详情页在新标签页打开，默认**独立布局**：
- 生成器只补充 `<head>`：页面标题 / description / canonical / OG / Twitter、JSON-LD、主题引导脚本、共享样式 `/assets/css/style.css` 与 `/assets/js/site.js`；
- `page.html` 决定整个 `<body>` 结构，不再注入全站 `<header class="site-header">`、`<footer class="site-footer">`、sprite、文章壳、页内 footer 或返回 label；模板自带 `<main id="content">`、`<h1>`、`.prose` 与 skip link 作为推荐起点，可自由替换为完全不同的页面设计；
- 主题仍按已保存偏好或系统设置生效；因为不含站点头部，主题按钮也不自动出现，需要时可在自己的页面结构中添加；
- 若放置了 `assets/page.css` 或 `assets/page.js`，`sync` 会自动在 `<head>` / `</body>` 前引入，不需要手写 `<link>` / `<script>` 标签；这两个文件会随页面发布到 `_site/`。

探索页源文件是受信任的作者 HTML，可以使用语义化标签、`<style>`、SVG 与交互容器；不要粘贴外部脚本或内联事件处理器（也见 [`security.md`](security.md)）。仍应保留唯一的 `<h1>`、必要的地标 / 跳转链接与可访问名称，以维持站点质量门。

首页探索卡片、探索归档卡片以及卡片内的「进入探索页面 / 打开外部链接」都会在新标签页打开（`target="_blank" rel="noopener noreferrer"` + `.visually-hidden` 的「（新窗口打开）」）。默认目标是本目录生成的 `index.html`；如需直接跳转到别人的页面，在 `page.html` 的 front matter 添加 `link: https://…` 即可（见下节字段表）。不要手改生成出来的 `index.html`，它每次 `sync` 都会重建。

## 6. Front matter 契约

文章 `正文.md` 与探索 `page.html` 顶部都是 `---` 包围的 front matter：

```yaml
---
title: 一套能撑住深浅色的设计变量
summary: 颜色、字号、行宽与圆角如何收敛到一层 token……
date: 2026-12-02
updated: 2026-12-07
category: 设计取舍
tags: 设计系统, 色彩
minutes: 7
kicker: Design / tokens
cover: 16:9
---
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | **必须与目录名完全一致**，`sync` 会校验；用于页面 `<title>`、`h1`、卡片与 feed |
| `summary` | 是 | meta description、OG / Twitter 描述、卡片摘要；`sync` 强制 ≤160 字符，超出会失败 |
| `date` | 是 | `YYYY-MM-DD`；首页与归档排序、JSON-LD `datePublished`、feed 时间 |
| `updated` | 否 | 缺省等于 `date`；更新内容时修改它，会显示在元信息与 `sitemap.xml` `lastmod` |
| `category` | 文章必填 | 卡片分类标签，并作为文章归档 facets 的第一项 |
| `tags` | 否 | 英文逗号分隔；文章显示为「标签」与 `article:tag`；探索与 `tag` 一起归一化为归档 facets；均参与归档标签筛选与搜索 |
| `minutes` | 文章必填 | 预计阅读分钟数（正整数） |
| `kicker` | 是 | 顶部英文眉题（纯拉丁文本，带 `lang="en"`） |
| `cover` | 否 | 卡片封面比例，只能是 `16:9`（默认）或 `4:3`；归档页复用同一封面；其他值会让 `sync` 报错 |
| `tag` | 探索可选 | 首页探索条目显示的标签；也是探索归档 facets 的第一项，缺省时回退到 `tags` 第一项或「探索」 |
| `link` | 探索可选 | 外部链接，必须是绝对 `http://` 或 `https://` URL；设置后首页探索卡片、探索归档卡片与「打开外部链接」入口在新标签页直接打开该地址，其余字段与本地 `index.html` 仍正常生成（可作源内容 / 直达备份）；相对路径、`javascript:` 等非 http(s) 值会让 `sync` 报错 |

校验规则由 `scripts/lib/articles.cjs` 实现：必填字段缺失、日期不是 `YYYY-MM-DD` 格式、`title` 与目录名不一致、`cover` 不在 `COVER_RATIOS`、`link` 不是绝对 `http(s)` URL、`summary` 过长都会让 `sync` / `build` 直接失败，而不是生成半成品页面。日期校验当前只检查 `YYYY-MM-DD` 文本格式，不验证真实日历日期或 `updated ≥ date`，作者提交前应自行确认。

### 6.1 facets 与搜索索引

- **facets 归一化**：`normalizeFacets` 去除首尾空白、忽略空值、不区分大小写去重，并保留首次出现顺序。
  - 文章 facets = `category + tags`；
  - 探索 facets = `tag + tags`。
- **搜索索引**：`normalizeSearch` 把目录名、摘要、分类 / 标签 / `tag`、kicker 拼成小写、空白折叠的文本，写入 `data-search` 供客户端搜索。
- 归档筛选语义：标签多选 OR、搜索按空白拆词 AND、项目语言 / 状态精确匹配，条件之间再 AND 组合。详细交互见 [`design-system.md`](design-system.md) 的「归档页与筛选」。

## 7. Markdown 支持范围

`正文.md` 由项目内置渲染器（`scripts/lib/markdown.cjs`）转成 HTML，刻意保持小而可审计的子集：

- `#` … `######` ATX 标题：每个标题自动获得由文本哈希得到的稳定 `id`（重复时追加 `-2`、`-3` 等后缀）；正文中的 `#` 会降级为 `h2`，保证文章页只有 front matter 生成的唯一 `h1`；
- 段落、段落内硬换行（行尾 `\` 或两个空格；推荐 `\`，避免 `git diff --check` 报行尾空白）；
- 无序 / 有序列表，缩进两级即嵌套；
- 围栏代码块（行首三个反引号，后跟语言名生成 `class="language-xxx"`）；
- 引用、分隔线；
- 表格（第二行 `| --- | ---: |` 控制对齐）；
- 行内代码、链接、图片、`**粗体**`、`*斜体*`。

**不支持原始 HTML**：正文先整体转义，`<` 一律按文字处理（包括 `<!-- 注释 -->`，会变成可见的普通文本段落，因此文章源文件中不要写 HTML 注释）。探索页 `page.html` 则是 HTML 主体源，注释正常生效。

## 8. 派生内容与首页区块

`npm run sync` 维护的派生区域（用 `<!-- sync:name:start/end -->` 标记，不要手改区间内部）：

- 首页：`posts`、`projects`、`explore`、`contributions`，以及 `writing-more`、`projects-more`、`explore-more`；
- 整文件：`sitemap.xml`、`feed.xml`；
- 整文件：根级归档页 `writing.html`、`explore.html`、`projects.html`；
- 整文件：每个 `pages/**/index.html`（文章与探索由源文件 + 生成的 `<head>` 生成；文章仍套共享文章壳，探索只保留 head、body 完全来自 `page.html`）。

首页区块顺序固定为 **文章 → 项目 → 探索**，顶部导航与 `data-section` 保持同一顺序。首页预览上限：文章 4、项目 4、探索 5，按现有顺序取前 N 项；仅当集合总数超过上限时，才在区块标题右侧、说明文字之上生成「查看全部 N 篇 / 个 / 条 →」链接，分别指向 `/writing.html`、`/projects.html`、`/explore.html`。

如果修改了首页 `index.html` 在 `<!-- sync:posts:start/end -->` 之外的手写内容，把 `scripts/lib/articles.cjs` 里的 `SITE_UPDATED` 改成当天日期；下次构建的 `sitemap.xml` 与 `feed.xml` 更新时间会随之更新。条目日期来自各自 front matter，不随 `SITE_UPDATED` 漂移。

### 8.1 首页区块修改规则

- **文章**：`.post-list` 由 `sync` 从 `pages/notes&writing/*/正文.md` 生成，最多 4 篇，不要手改。
- **项目**：`.project-grid` 由 `sync` 从 `assets/data/repos.json` 生成，首页最多 4 个，不要手改。卡片描述行显示最新一次 commit 的 7 位短编号并链接到 GitHub commit；仓库名与 commit 编号是两个独立链接，卡片用 `data-repo` 标记以便刷新重绘。仓库有变动时运行 `npm run repos` 再 `npm run sync`（只收录公开、非 fork 仓库，归档仓库排最后）。
- **探索**：`.explore-accordion` 由 `sync` 从 `pages/explore&experiments/*/page.html` 顶部 front matter 生成，最多 5 条，不要手改。探索详情页本身采用独立布局：`<body>` 结构来自 `page.html`，不再套全站 header/footer。悬停 / 键盘焦点仍只展开预览；点击卡片任意位置、头部或底部入口都会在新标签页打开条目（`target="_blank" rel="noopener noreferrer"`）。条目默认指向本目录生成的 `index.html`；在 `page.html` front matter 设置 `link:` 后改为直接打开该外部链接，本地 `index.html` 仍会生成。
- **归档页**：`writing.html`、`explore.html`、`projects.html` 由 `sync` 生成，列出全部条目；文章归档为单列行卡片（同标签页打开），探索归档为三列画廊卡片（≤960px 两列、≤480px 单列，封面在上，卡片在新标签页打开，支持 `link:` 外链），项目归档为两列网格。卡片直接链接各条目独立 `index.html` 或配置的外部链接，筛选与搜索是 `site.js` 的渐进增强，无 JS 时全部可见。
- **Hero 侧栏**：GitHub 贡献卡由 `sync` 从 `assets/data/contributions.json` 生成，不要手改；刷新按钮本地调用 `POST /__refresh`（`contributions → repos → sync → build`），线上只重读已部署快照并重绘；两种方式都会同时重绘贡献卡与项目卡最新 commit 链接。每次 Pages 部署（push / 手动 / 每 6 小时定时）都会先自动抓取新数据并部署（不改仓库快照），需要更新仓库快照时本地运行 `npm run contributions && npm run repos` 再 `npm run sync`（步骤见 [`operations.md`](operations.md)）。

## 9. 哪些是源文件，哪些是产物

| 文件 | 性质 | 是否提交 |
| --- | --- | --- |
| `pages/**/正文.md`、`pages/**/page.html` | 内容源 | 提交 |
| `pages/**/img/`、`pages/**/assets/` | 内容资产 | 提交 |
| `pages/**/index.html`、`writing.html`、`explore.html`、`projects.html` | 构建产物 | **不提交**（已 gitignore） |
| `sitemap.xml`、`feed.xml` | 构建产物 | **不提交** |
| `_site/` | 部署产物 | **不提交** |
| `index.html`（首页） | 源文件，仅 `sync:` 区间是生成的 | 提交 |

仓库只保存源文件，因此不存在「改了 Markdown 忘了跑生成」的状态；也不允许为了让测试通过而手改生成结果。

## 10. 共享布局、归档与规划

`<header class="site-header">`、`<footer class="site-footer">`、内联图标 sprite 与主题引导脚本由 `scripts/sync.cjs` 的 `renderShell()` 统一生成到首页、404、文章详情页与三个归档页。要改共享页头页脚，改 `renderShell()` 后运行 `npm run sync`；测试会归一化后逐字比对共享页面（文章页、归档页等）与首页。

探索详情页使用 `renderShell({ layout: 'bare' })`：只生成 `<head>`（meta、主题引导、样式、脚本），`<body>` 完全由 `page.html` 决定，不含全站 header/footer，因此测试不再要求探索详情页共享全站 header/footer，但仍校验其 `<head>` 元信息、`h1` 唯一、`id` 唯一、本地链接与页面资源可解析。

内容页位于三层目录，所有资源使用根绝对路径 `/assets/...`，避免 `../` 数错层数；链接规则：文章详情页与探索详情页不再生成/保留返回归档的 label；归档页保留指向对应首页锚点的返回入口（`/index.html#writing` 等）。

**独立的项目详情页（规划中）**：`projects.html` 已列出全部公开仓库；如需每个仓库独立详情页，可仿照探索页在 `pages/` 下建目录，并在 `scripts/sync.cjs` 的 sitemap 与首页/归档生成逻辑中追加条目，同时更新测试与文档。探索详情页已经示范了独立布局（`layout: 'bare'`）与可选 `link:` 外链；这仍属于架构扩展，需先评估 ADR。

## 11. 编辑与发布检查清单

- [ ] 标题与目录名一致，`summary` ≤160 字符且能独立说明内容
- [ ] 日期、`updated`、`category` / `tag`、`minutes`、`kicker` 完整且格式合法
- [ ] `cover` 仅使用 `16:9` 或 `4:3`
- [ ] 图片放在 `img/`，文件名小写 kebab-case，使用相对路径引用
- [ ] 文章未使用原始 HTML；探索页未粘贴外部脚本 / 内联事件
- [ ] 探索页保留语义结构（唯一 `<h1>`、必要时 `<main>` / 跳转链接 / 可访问名称），或已知例外被评审接受
- [ ] 探索页如配置 `link:`，确认为绝对 `http(s)` URL；点击卡片 / 头部 / 底部入口均在新标签页打开
- [ ] 探索页如含自定义布局，已在桌面、≤480px 与深浅主题下预览
- [ ] 本地运行 `npm run sync` 或 `npm run build` 成功
- [ ] 首页卡片、归档页与详情页链接显示正常（必要时 `npm run serve` 预览）
- [ ] 没有提交任何生成产物
- [ ] 若变更面向访客，已在 [`CHANGELOG.md`](../CHANGELOG.md) 的 `Unreleased` 记录

## 12. 数据快照契约

`assets/data/*.json` 是唯一提交到仓库的运行时数据，也是离线 / CI 构建的数据源。浏览器运行时只读取同源快照，不直接请求 GitHub；刷新由 `npm run contributions` / `npm run repos`、本地 `POST /__refresh` 或每次 Pages 部署（含每 6 小时定时）完成。两个文件都使用 JSON 对象、`fetched` 为 `YYYY-MM-DD`，内容未变化时脚本不重写文件；解析失败时不写文件，保留上一份有效快照。

### 12.1 `assets/data/contributions.json`

```json
{
  "source": "https://github.com/users/ziangdotz/contributions",
  "fetched": "2026-12-21",
  "days": [
    ["2025-12-21", 0, 0]
  ]
}
```

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| `source` | string | 固定为 GitHub 贡献日历页 URL |
| `fetched` | string | 抓取当天日期 `YYYY-MM-DD`；刷新重绘时保持此快照日期 |
| `days[]` | tuple | `[date, level, count]`：日期 `YYYY-MM-DD`、贡献等级 `0`–`4` 整数、贡献次数非负数字；按日期升序，重复运行顺序稳定 |
| 完整性 | — | 解析要求至少 7 个日历单元格；若页面存在「N contributions」汇总且可解析，必须与单元格合计一致；否则抛错且不写出文件 |

首页与 `site.js` 以周日为列首把 `days` 分为周列，取最后 26 列（`CONTRIBUTION_WEEKS = 26`）渲染拼格并计算总数、活跃天数、最长连续天数与月份跨度。快照可包含多于 26 周的历史（当前约一年），展示窗口始终取尾部 26 列。

### 12.2 `assets/data/repos.json`

```json
{
  "source": "https://api.github.com/users/ziangdotz/repos?per_page=100&sort=pushed",
  "fetched": "2026-12-21",
  "repos": [
    {
      "name": "ziangdotz.github.io",
      "description": "",
      "language": "HTML",
      "topics": [],
      "stars": 0,
      "forks": 0,
      "archived": false,
      "fork": false,
      "homepage": "",
      "license": "",
      "pushed": "2026-12-16",
      "url": "https://github.com/ziangdotz/ziangdotz.github.io",
      "commit": "187732e057ca3cb1a0e1331a5856367e7d43b3b7",
      "weekly": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 0, 0]
    }
  ]
}
```

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| `repos[].name` / `url` | string | 必须为公开、非 fork 仓库；`url` 必须是 `https://github.com/ziangdotz/<name>`，浏览器刷新仅接受该前缀的 commit 链接 |
| `description` / `language` / `homepage` / `license` | string | 缺失时为空串；`license` 保存 SPDX ID（如 `MIT`）或空串 |
| `topics` | string[] | 最多 6 个主题标签 |
| `stars` / `forks` | number | 非负整数（GitHub 计数快照） |
| `archived` / `fork` | boolean | 归档仓库保留并排在末尾；fork 仓库在抓取时过滤，不进入快照 |
| `pushed` | string | 最近推送日期 `YYYY-MM-DD`，用于推导「持续迭代 / 暂停维护 / 已归档」徽标（6 个月窗口按 `SITE_UPDATED` 计算） |
| `commit` | string | 最新提交完整 40 位小写十六进制 SHA，或空串；单仓库抓取失败沿用上一份有效 SHA；离线 `--file` 解析沿用上一份快照编号而不发起提交 API 请求 |
| `weekly` | number[] \| 省略 | 可选，最近 26 周每周提交数（来自 `stats/participation` 尾部 26 桶）；为 `null` / 缺失或全 0 时卡片省略 sparkline，不画假数据 |
| 排序 | — | 归档仓库排最后；同组按 `pushed` 倒序、再按 `name` 升序 |

首页只取排序后前 4 个仓库，`projects.html` 展示全部快照仓库。浏览器端刷新（`site.js` 的 `applySnapshots()`）会以 `fetched` 为锚重算状态窗口，并同时重绘贡献拼格与项目卡最新 commit 链接；项目卡结构变更时须同步 `scripts/sync.cjs` 与 `assets/js/site.js` 两处渲染器，避免静态首屏与刷新后不一致。
