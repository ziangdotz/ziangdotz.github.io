# 架构

## 一句话

零运行时依赖、无打包器的静态站点：内容以源文件提交（`pages/**/正文.md`、`pages/**/page.html`），
GitHub Actions 在推送后运行零依赖的 Node 生成脚本（`npm run build`），把渲染结果收集到 `_site/` 并作为 Pages artifact 发布。
仓库里不提交生成结果，浏览器只加载原生 HTML / CSS / JS。

## 分层

```text
浏览器
  ├── HTML 页面（index / 404 / pages/**/index.html）
  │     ├── 内联 <svg> sprite（每页需要的图标）
  │     ├── 内联主题引导脚本（首屏前应用主题，避免闪烁）
  │     └── <link> 到共享 CSS、字体与 site.js（根绝对路径）
  ├── assets/css/style.css   @layer tokens → base → components → pages → utilities → overrides
  ├── assets/js/site.js      双态主题、导航高亮、年份、Hero 聚光、探索手风琴、单行标题滚动（defer）
  └── 静态元文件              sitemap.xml / feed.xml / site.webmanifest / robots.txt

内容源（pages/，一个 item 一个目录，目录名即标题）
  ├── pages/notes&writing/<标题>/正文.md         Markdown 正文 + front matter
  ├── pages/notes&writing/<标题>/img/            封面与插图
  ├── pages/explore&experiments/<标题>/page.html 正文片段
  └── pages/explore&experiments/<标题>/assets/   可选 page.css / page.js

模板与文档（不进入部署产物）
  ├── templates/article.md       新文章模板（npm run new 读取）
  ├── templates/explore.html     新探索页模板（npm run new 读取）
  ├── docs/                      架构、设计系统、内容、质量、运维与 ADR
  └── README.md

本地工具（不进入部署产物）
  ├── scripts/new.cjs        创建文章或探索页（读模板，随后同步）
  ├── scripts/sync.cjs       渲染 Markdown、生成页面、重写首页与元文件
  ├── scripts/build.cjs      运行 sync，再按白名单收集可发布文件到 _site/
  ├── scripts/contributions.cjs  抓取 GitHub 贡献日历 → assets/data/contributions.json
  ├── scripts/repos.cjs      抓取公开仓库列表 → assets/data/repos.json
  ├── scripts/lib/articles.cjs   内容发现、front matter、URL 规则
  ├── scripts/lib/markdown.cjs   内置 Markdown 渲染器（零依赖）
  ├── scripts/lib/html.cjs       共享转义
  ├── scripts/lib/http.cjs   两个抓取脚本共用的 HTTPS GET（支持代理）
  ├── tests/site.test.cjs    node:test，零依赖
  └── .github/workflows/     ci.yml（Node 20/22：build + test）与 deploy.yml（build + test + 发布 _site/）
```

## 构建与部署链路

```text
pages/**/正文.md | page.html + assets/data/*.json + index.html
        │  npm run sync（scripts/sync.cjs）
        ▼
pages/**/index.html、sitemap.xml、feed.xml、writing/*.html、explore/*.html、index.html 的 sync: 区间
        │  npm run build（scripts/build.cjs）
        ▼
_site/  ← 按 PUBLISH 白名单收集，过滤 正文.md / page.html / *.md
        │  .github/workflows/deploy.yml
        ▼
GitHub Pages artifact → https://ziangdotz.github.io
```

- `npm run build` 先跑 `sync`，再清空并重建 `_site/`；白名单只含 `index.html`、`404.html`、`feed.xml`、`sitemap.xml`、`robots.txt`、`favicon.ico`、`site.webmanifest`、`.nojekyll`、`assets`、`pages`、`writing`、`explore`。
- `pages/**/index.html`、`sitemap.xml`、`feed.xml`、`writing/*.html`、`explore/*.html`、`_site/` 都是构建产物，已加入 `.gitignore`，不提交。
- 首页 `index.html` 是手写源文件，只有 `<!-- sync:... -->` 区间由生成器维护。
- 页面专属的 `assets/page.css`、`assets/page.js` 由 `sync` 自动引入生成页，属于要发布的页面资产，会进入 `_site/`。

## 派生内容的边界

每个 item 顶部都是 `---` 包围的 front matter，是标题、摘要、日期等字段的唯一事实来源。
`title` 必须与目录名一致，`sync` 会校验。派生结果：

| 产物 | 位置 |
| --- | --- |
| 文章页 | `pages/notes&writing/<标题>/index.html`，由 `正文.md` 渲染并套上共享 chrome |
| 探索页 | `pages/explore&experiments/<标题>/index.html`，由 `page.html` 套上共享 chrome |
| `posts` | `index.html` 的 `.post-list` 卡片 |
| `explore` | `index.html` 的探索手风琴卡片 |
| `contributions` | `index.html` Hero 右侧的 GitHub 贡献卡（来自 `assets/data/contributions.json`） |
| `projects` | `index.html` 的项目卡片列表（来自 `assets/data/repos.json`） |
| 跳转存根 | `writing/*.html`、`explore/*.html`，`meta refresh` + `canonical` + `noindex` |
| — | `sitemap.xml`、`feed.xml` 整体生成 |

页面骨架由 `scripts/sync.cjs` 的 `renderShell()` 生成：页头、页脚、sprite、主题引导脚本只写一次。
内容页在三层目录下，所以全部用根绝对路径（`/assets/...`），不需要数 `../` 的层数。

`title` 用中文时 URL 会百分号编码，`&` 额外写成 `%26`（裸 `&` 在 `href` 里会被当作查询串起点）。
浏览器解码后仍能定位到 `&` 目录。

首页 Hero 的贡献卡与项目卡片与站点其余部分一样是静态产物：`scripts/contributions.cjs` 抓取 GitHub 的贡献日历并写成
`assets/data/contributions.json`，`scripts/repos.cjs` 抓取公开仓库列表并写成 `assets/data/repos.json`，
`sync` 只读这两份快照。浏览器不请求 GitHub，CI 也不需要网络。

文章正文里的每个标题会被补上由标题文本哈希得到的稳定 `id`（重复时追加 `-2`），供目录与深链使用。

## 为什么保留生成脚本，但不引入打包器

站点仍不引入框架、打包器或任何 npm 依赖：生成器是普通的 Node 脚本（仅用内置模块），
测试是 `node:test`，CI 不需要 `npm install`。引入一个只调用本地脚本的 `npm run build` 步骤，
换来的是「写 md → push → 自动渲染部署」：生成产物不再进仓库，也就不会出现「改了源文件忘了同步」的状态。

## 什么时候应该重新考虑构建工具

出现任一情况再考虑引入打包器或更重的构建链：

1. 需要多语言，且生成器的模板拼接开始重复；
2. 样式需要预处理器或 CSS 模块，`@layer` 已无法控制耦合；
3. 需要资源哈希、代码分割或对旧浏览器做语法降级。

在那之前，保持「零依赖脚本 + 原生三件套」是更轻的选择。
详见 [`decisions/0001-no-build.md`](decisions/0001-no-build.md)。
