# ziangdotz.github.io

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea44f?logo=github)](https://ziangdotz.github.io)

> 个人主页与知识空间，托管在 GitHub Pages 上的纯静态站点。

🔗 <https://ziangdotz.github.io>

## 特点

- 原生 HTML / CSS / JavaScript，无运行时依赖、无打包器；CI 用零依赖的 Node 脚本渲染并发布 `_site/`
- 一个样式表、一个脚本，直接修改即可生效
- 支持跟随系统的浅色 / 深色主题，并记住手动选择（点图标在浅色与深色间切换，Shift + 点击回到跟随系统）
- 一份调色板：每个颜色都写成 `light-dark()`，由 `color-scheme` 决定用哪一边，没有第二份深色变量
- 无第三方运行时依赖，无统计脚本、无 Cookie；仅用 `localStorage` 存主题偏好
- 字体只保留拉丁子集（约 72 KB），中文走系统字体
- 文章与探索页只写源文件：`正文.md` / `page.html` 顶部的 front matter 是唯一事实来源，
  构建时自动渲染成 HTML、生成首页卡片、sitemap、Atom feed 与页面元信息
- 写 md → push → 自动构建部署，不需要在本地跑生成器

## 写一篇新文章

```bash
npm run new -- --title "文章标题" --summary "摘要" --category "分类" \
  --tags "标签" --minutes 6 --kicker "Notes / topic"
```

编辑 `pages/notes&writing/文章标题/正文.md`，然后 `git push`。
GitHub Actions 会渲染 Markdown、生成页面并部署——仓库里不提交生成结果。

## 本地预览

站点是纯静态文件。构建一次，然后起任意静态服务器（不要直接双击 HTML 打开）：

```bash
npm run build        # 渲染页面并收集到 _site/
npm run serve        # python -m http.server 8000
```

然后访问 <http://localhost:8000>（读仓库根目录）或 <http://localhost:8000/_site/>（读发布产物）。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 渲染全部页面并收集发布产物到 `_site/`（CI 与部署使用） |
| `npm run serve` | 本地静态服务器（端口 8000） |
| `npm test` | 运行全部检查（`node --test`，无依赖） |
| `npm run new -- --title "<标题>"` | 创建新文章目录与 `正文.md` |
| `npm run new -- --title "<标题>" --explore` | 创建新探索页目录与 `page.html` |
| `npm run sync` | 只跑渲染步骤（不收集 `_site/`），本地迭代时用 |
| `npm run contributions` | 抓取 GitHub 贡献日历，更新 `assets/data/contributions.json` |
| `npm run repos` | 抓取公开仓库列表，更新 `assets/data/repos.json` |
| `npm run check:sync` | 检查生成器是否幂等（产物是否已是最新，不写文件） |

## 目录结构

```text
.
├── index.html                  # 首页：概览 / 文章 / 项目 / 探索
├── 404.html                    # 404 页面（全部使用根绝对路径）
├── pages/                      # 全部内容：一个 item 一个目录，目录名即标题
│   ├── notes&writing/          #   文章：正文.md + img/ + 生成的 index.html
│   └── explore&experiments/    #   探索：page.html + assets/ + img/ + 生成的 index.html
├── writing/                    # 旧地址跳转存根（由 sync 生成，勿手改）
├── explore/                    # 旧地址跳转存根（由 sync 生成，勿手改）
├── templates/
│   ├── article.md              # 新文章模板（npm run new 读取并替换 front matter）
│   └── explore.html            # 探索页模板（同上）
├── scripts/
│   ├── new.cjs                 # 读取模板创建文章或探索页，随后同步
│   ├── sync.cjs                # 渲染 Markdown、生成页面 / 首页卡片 / sitemap / feed / 跳转存根
│   ├── build.cjs               # 运行 sync，并按白名单收集可发布文件到 _site/
│   ├── contributions.cjs       # 抓取 GitHub 贡献日历 → assets/data/contributions.json
│   ├── repos.cjs               # 抓取公开仓库列表 → assets/data/repos.json
│   └── lib/
│       ├── articles.cjs        # 内容发现、front matter 解析、URL 规则
│       ├── markdown.cjs        # 内置 Markdown 渲染器（无依赖）
│       ├── html.cjs            # 共享转义
│       └── http.cjs            # 抓取脚本共用的 HTTPS GET（支持代理）
├── assets/
│   ├── css/style.css           # 全站样式（@layer 分层 + token + 组件 + 页面）
│   ├── js/site.js              # 双态主题、导航高亮、年份、Hero 聚光、探索手风琴、单行标题滚动
│   ├── data/contributions.json # GitHub 贡献快照（由 npm run contributions 刷新）
│   ├── data/repos.json         # 公开仓库快照（由 npm run repos 刷新）
│   ├── fonts/                  # Inter 拉丁子集及许可证
│   └── img/                    # 图标、社交预览图
├── tests/site.test.cjs         # 链接、元信息、布局一致性、对比度与预算检查
├── docs/                       # 架构、设计系统、内容、质量、运维文档与 decisions/ ADR
├── .github/workflows/
│   ├── ci.yml                  # Node 20/22 矩阵：npm run build + npm test
│   └── deploy.yml              # 推送 main：build → test → 上传 _site/ 部署 Pages
├── site.webmanifest
├── robots.txt
├── favicon.ico
├── package.json
├── .editorconfig
├── .gitattributes
└── .nojekyll
```

## 修改内容

- **首页内容**：编辑 `index.html` 中 `#writing`、`#projects`、`#explore` 三个区块（页面顺序为文章 → 项目 → 探索）；`.post-list`、`.project-grid`、`.explore-accordion` 与 Hero 贡献卡内部由 `npm run sync` 维护，不要手改
- **文章**：`npm run new -- --title "标题"`，编辑 `pages/notes&writing/<标题>/正文.md`，推送即自动渲染
- **探索**：`npm run new -- --title "标题" --explore`，编辑 `pages/explore&experiments/<标题>/page.html`，推送即自动渲染
- **样式**：编辑 `assets/css/style.css`；token 在 `@layer tokens`，颜色只用 `light-dark()`
- **交互**：编辑 `assets/js/site.js`
- **导航**：顶部导航与页面区块通过 `data-section` 和对应的 `id` 关联

详细约定见 [`docs/content.md`](docs/content.md) 与 [`docs/design-system.md`](docs/design-system.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | 分层、构建与部署链路、派生内容边界、何时该引入打包器 |
| [`docs/design-system.md`](docs/design-system.md) | token 表、对比度表、字号/行高/行宽阶梯、交互、响应式、可访问性、组件清单 |
| [`docs/content.md`](docs/content.md) | 目录与命名、新增文章/探索页的步骤、元数据契约、同步规则 |
| [`docs/quality.md`](docs/quality.md) | 测试按「防什么事故」组织，CI 与浏览器基线 |
| [`docs/operations.md`](docs/operations.md) | 部署、字体子集重建、404 排查、缓存与隐私 |
| [`docs/decisions/`](docs/decisions/) | ADR：为什么没有打包器只有零依赖生成脚本、为什么单份 `light-dark()` 调色板 |

## 隐私

站点不加载任何第三方脚本、字体或统计服务，不使用 Cookie，也不收集个人数据。
唯一的浏览器存储是 `localStorage` 里的 `site-theme`（值为 `light` / `dark`），用于记住主题选择；删掉这个键就回到跟随系统。
测试会拦截任何指向非本站域名的运行时资源（GitHub 主页链接除外）。

## 部署

由 GitHub Actions 构建并发布（`.github/workflows/deploy.yml`）：

1. 提交并推送改动到 `main`（建议经 PR 让 CI 跑一遍）；
2. 在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**；
3. 推送 `main` 后，Actions 会依次执行 `npm run build` → `npm test` → 上传 `_site/` 为 Pages artifact 并部署；
4. 等待工作流完成后访问 <https://ziangdotz.github.io>。

生成结果（`pages/**/index.html`、`sitemap.xml`、`feed.xml`、`writing/*.html`、`explore/*.html`、`_site/`）不提交，
仓库里只保存源文件；`_site/` 中的 `.nojekyll` 让 Pages 原样发布静态文件。
