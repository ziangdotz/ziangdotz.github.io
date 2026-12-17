# 内容维护

## 命名与目录约定

| 对象 | 约定 | 示例 |
| --- | --- | --- |
| 内容目录 | 目录名 = 标题（`title` 字段必须完全一致），可含中文、空格、`&`、`：`；不得含 `< > : " / \ \| ? *` 或以点/空格结尾 | `pages/notes&writing/一套能撑住深浅色的设计变量/` |
| 文章源文件 | 固定名 `正文.md`，front matter 在首行 | `正文.md` |
| 探索页源文件 | 固定名 `page.html`，只写正文片段，front matter 在首行 | `page.html` |
| 生成页面 | 固定名 `index.html`，与源文件同目录，不提交、不手改 | `index.html` |
| 页面专属资源 | 放在 item 目录的 `assets/` 下，固定名 `page.css` / `page.js` 会被自动引入；其他资源按用途小写连字符命名 | `assets/page.css`、`assets/page.js` |
| 内容图片 | 放在 item 目录的 `img/` 下，小写连字符命名，不带空格与中文 | `img/cover.svg` |
| 站点级图片 / 图标 | `assets/img/`，小写连字符命名 | `assets/img/og-image.png` |
| 全局样式 / 脚本 | 单文件：`assets/css/style.css`、`assets/js/site.js` | — |
| 数据快照 | `assets/data/<来源>.json`，由同名脚本刷新 | `assets/data/repos.json` |
| 脚本 | `scripts/<动词>.cjs`，共享库放 `scripts/lib/<名词>.cjs`；全部小写 | `scripts/sync.cjs`、`scripts/lib/markdown.cjs` |
| 模板 | `templates/<类型>.<ext>`，只放源文件骨架，不放整页 chrome | `templates/article.md` |
| 文档 | `docs/<主题>.md`，决策记录放 `docs/decisions/NNNN-<slug>.md` | `docs/design-system.md`、`docs/decisions/0002-light-dark-tokens.md` |
| 跳转存根 | `writing/<旧 slug>.html`、`explore/<旧 slug>.html`，由 `sync` 生成，不手改 | `writing/design-tokens.html` |

通用编码约定（`.editorconfig` / `.gitattributes` 强制）：UTF-8 无 BOM、LF 换行、文件末尾换行、2 空格缩进；
Markdown 正文使用中文全角标点与代码内英文标点混排时，保持同一段落风格一致。

目录职责边界：

- `pages/` 只放内容源与页面资产（图片、`page.css`、`page.js`），不放脚本、模板或文档
- `assets/` 只放站点级共享资源与数据快照；页面专属资源留在各自 item 的 `assets/`
- `scripts/` 只放本地/CI 工具，不进入 `_site/`；`docs/`、`templates/`、`tests/` 同样不发布
- `_site/` 是 `npm run build` 的部署产物目录，任何时候都不手改、不提交

## 目录结构

所有内容都在 `pages/` 下，**一个 item 一个目录，目录名就是标题**：

```
pages/
  notes&writing/                      ← 文章
    一套能撑住深浅色的设计变量/
      正文.md                         ← 你编辑的源文件（Markdown）
      img/                            ← 封面与正文插图
      index.html                      ← 生成产物，不要手改
  explore&experiments/                ← 探索
    鹈鹕自行车：模型对比/
      page.html                       ← 你编辑的源文件（正文片段）
      assets/page.css                 ← 可选，自动引入
      assets/page.js                  ← 可选，自动引入
      img/                            ← 这一页用到的图片
      index.html                      ← 生成产物，不要手改
```

目录名即 URL 段：`/pages/notes&writing/<标题>/`。中文与 `&` 都合法，链接里 `&` 写作 `%26`，
浏览器解码后仍能找到 `&` 目录。

## 新增一篇文章

```bash
npm run new -- --title "文章标题" \
  --summary "一句话摘要" --category "工程取舍" \
  --tags "架构, 取舍" --minutes 6 --kicker "Engineering / notes"
```

只有 `--title` 必填；其余字段有默认值，可在生成后直接改 `正文.md` 顶部的 front matter。
标题会直接做目录名，不能含 `< > : " / \ | ? *`，也不能以点或空格结尾；目录已存在时会拒绝覆盖。

命令会：

1. 读取 `templates/article.md`，把 front matter 字段替换成命令行参数（或默认值），写入 `pages/notes&writing/<标题>/正文.md`，并创建 `img/`；
2. 在本地跑一次 `sync` 渲染，方便你立刻预览。

之后编辑 `正文.md`，**直接提交并推送**——GitHub Actions 会在部署前重新渲染。
生成结果（`pages/**/index.html`）是构建产物，不提交。

本地想先看效果：`npm run build`（渲染 + 收集到 `_site/`），或 `npm run sync`（只渲染）。

## 新增一个探索页

```bash
npm run new -- --title "探索标题" --explore \
  --summary "一句话摘要" --kicker "Explore / topic" --tag 实验
```

读取 `templates/explore.html` 生成 `page.html`（只写正文片段），并创建 `assets/` 与 `img/`。
页头、页脚、导航、meta 由生成器补上。如果放了 `assets/page.css` 或 `assets/page.js`，`sync` 会自动在 `<head>` / `</body>` 前引入，不需要手写标签；
这两个文件是页面资产，会随页面一起发布到 `_site/`。

## Markdown 支持范围

`正文.md` 由项目内置的渲染器（`scripts/lib/markdown.cjs`）转成 HTML，支持：

- `#` … `######` ATX 标题（自动获得 `id="h-<8位哈希>"`，重复标题追加 `-2`）；其中 `#` 会被降级渲染为 `h2`，保证文章页只有 front matter 生成的唯一 `h1`
- 段落、段落内硬换行（行尾两个空格）
- 无序 / 有序列表，缩进两级即嵌套
- 围栏代码块（``` 后跟语言名会变成 `class="language-xxx"`）
- 引用、分隔线
- 表格（第二行写 `| --- | ---: |` 控制对齐）
- 行内代码、链接、图片、`**粗体**`、`*斜体*`

**不支持原始 HTML**：正文会被完整转义，`<` 一律是文字（包括 `<!-- 注释 -->`，会变成可见的普通文本段落，所以文章源文件里不要写 HTML 注释）。
探索页反过来——`page.html` 写的就是 HTML，注释在 `page.html` 中正常生效，但会被 `new` 原样带入草稿。

## 元数据契约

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
| `title` | 是 | **必须与目录名完全一致**，`sync` 会校验；同时用于页面 title、h1、卡片与 feed |
| `summary` | 是 | meta description、og/twitter 描述、卡片摘要；建议 ≤160 字符 |
| `date` | 是 | `YYYY-MM-DD`，首页排序与 JSON-LD `datePublished` |
| `updated` | 否 | 缺省等于 `date`；有更新时改它，会显示在元信息与 sitemap |
| `category` | 文章必填 | 卡片上的分类标签 |
| `tags` | 否 | 逗号分隔；显示为「标签」与 `article:tag` |
| `minutes` | 文章必填 | 预计阅读分钟数 |
| `kicker` | 是 | 顶部英文眉题（纯拉丁文本，带 `lang="en"`） |
| `cover` | 否 | 首页卡片封面比例，只能是 `16:9`（默认）或 `4:3`；其他值会让 `sync` 报错 |
| `tag` | 探索可选 | 显示在首页探索条目的标签 |

`npm run sync` 负责的派生区域（用 `<!-- sync:name:start/end -->` 标记，不要手改区间内部）：

- 首页：`posts`、`explore`、`contributions`、`projects`
- 整文件：`sitemap.xml`、`feed.xml`
- 整文件：每个 `pages/**/index.html`（由源文件 + 共享 chrome 生成）
- 整文件：`writing/*.html`、`explore/*.html` 的跳转存根（映射表在 `scripts/sync.cjs` 的 `REDIRECTS`）

## 旧地址

迁移前的 `writing/<slug>.html` 与 `explore/<slug>.html` 保留为**跳转存根**：一个 `meta refresh` +
`rel="canonical"` + `noindex` 的极简页面。GitHub Pages 不能做服务端 301，所以用这种方式让旧链接不 404。

首页 `index.html` 在 `<!-- sync:posts:start/end -->` 之外有实质改动时，把
`scripts/lib/articles.cjs` 里的 `SITE_UPDATED` 改成当天日期，下次构建的 `sitemap.xml` 与
`feed.xml` 更新时间会随之更新。

## 哪些是源文件，哪些是产物

| 文件 | 性质 | 是否提交 |
| --- | --- | --- |
| `pages/**/正文.md`、`pages/**/page.html` | 源文件 | 提交 |
| `pages/**/img/`、`pages/**/assets/` | 源文件 | 提交 |
| `pages/**/index.html` | 构建产物 | **不提交**（已 gitignore） |
| `sitemap.xml`、`feed.xml` | 构建产物 | **不提交** |
| `writing/*.html`、`explore/*.html` | 构建产物（跳转存根） | **不提交** |
| `_site/` | 部署产物 | **不提交** |
| `index.html`（首页） | 源文件，仅 `sync:` 区间是生成的 | 提交 |

仓库里只有源文件，所以不存在「改了 md 忘了跑生成」这种状态。

## 修改文章区块、项目或探索

首页区块顺序为 **文章 → 项目 → 探索**，顶部导航与 `data-section` 保持同一顺序。

- **文章**：首页 `.post-list` 由 `npm run sync` 从 `pages/notes&writing/*/正文.md` 生成，不要手改
- **项目**：`.project-grid` 由 `npm run sync` 从 `assets/data/repos.json` 生成，不要手改；仓库有变动时运行 `npm run repos` 再 `npm run sync`（只收录公开、非 fork 的仓库，归档的排最后）
- **探索**：`.explore-accordion` 里的卡片由 `npm run sync` 从 `pages/explore&experiments/*/page.html` 顶部的 front matter 生成，不要手改
- **Hero 侧栏**：GitHub 贡献卡由 `npm run sync` 从 `assets/data/contributions.json` 生成，不要手改；数据过期时运行 `npm run contributions` 再 `npm run sync`（步骤见 [`operations.md`](operations.md)）

## 共享布局

`<header>`、`<footer>`、内联图标 sprite、主题引导脚本不再逐页手写，而是由 `scripts/sync.cjs` 的
`renderShell()` 统一生成到每个 `pages/**/index.html`。内容页在三层目录下，所以全部用根绝对路径
（`/assets/...`），避免 `../` 数错层数。

要改页头页脚，改 `renderShell()`，然后 `npm run sync`；测试会归一化后逐字比对每个生成页面与首页。

## 新增项目详情页（规划中）

如需独立项目页，可仿照探索页在 `pages/` 下建目录，并在 `scripts/sync.cjs` 的 sitemap 部分追加条目。
