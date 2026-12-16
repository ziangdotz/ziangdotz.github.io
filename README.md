# ziangdotz.github.io

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea44f?logo=github)](https://ziangdotz.github.io)

> 个人主页与知识空间，托管在 GitHub Pages 上的纯静态站点。

🔗 <https://ziangdotz.github.io>

## 特点

- 原生 HTML / CSS / JavaScript，部署时没有框架、打包和构建步骤
- 一个样式表、一个脚本，直接修改即可生效
- 支持跟随系统的浅色 / 深色主题，并记住手动选择（三态：跟随系统 → 浅色 → 深色）
- 一份调色板：每个颜色都写成 `light-dark()`，由 `color-scheme` 决定用哪一边，没有第二份深色变量
- 无第三方运行时依赖，无统计脚本、无 Cookie；仅用 `localStorage` 存主题偏好
- 字体只保留拉丁子集（约 72 KB），中文走系统字体
- 文章与探索页元数据只写一遍：`npm run sync` 从页面头部的注释生成首页卡片、探索预览、sitemap、Atom feed 与页面元信息

## 本地预览

站点是纯静态文件。启动任意静态服务器即可，不要直接双击 HTML 打开：

```bash
npm run serve        # python -m http.server 8000
# 或
npx serve .
```

然后访问 <http://localhost:8000>。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run serve` | 本地静态服务器（端口 8000） |
| `npm test` | 运行全部检查（`node --test`，无依赖） |
| `npm run new -- --slug <slug> --title "<标题>"` | 从模板创建新文章并同步派生内容 |
| `npm run sync` | 按文章元数据重新生成首页卡片、sitemap、feed 与元信息 |
| `npm run check:sync` | 只检查派生内容是否最新（CI 与测试使用） |

## 目录结构

```text
.
├── index.html                  # 首页：概览 / 文章 / 项目 / 探索
├── 404.html                    # 404 页面（全部使用根绝对路径）
├── writing/                    # 文章，每篇顶部带 article-meta 注释
├── explore/                    # 探索页，每页顶部带 explore-meta 注释
├── templates/article.html      # 新文章模板（由 npm run new 使用）
├── templates/explore.html      # 探索页模板
├── scripts/
│   ├── new.cjs                 # 创建文章
│   ├── sync.cjs                # 生成首页卡片 / sitemap / feed / 元信息
│   └── lib/articles.cjs        # 文章发现与元数据解析
├── assets/
│   ├── css/style.css           # 全站样式（@layer 分层 + token + 组件 + 页面）
│   ├── js/site.js              # 三态主题、导航高亮与年份
│   ├── fonts/                  # Inter 拉丁子集及许可证
│   └── img/                    # 图标、社交预览图
├── tests/site.test.cjs         # 链接、元信息、布局一致性、对比度与预算检查
├── docs/                       # 架构、设计系统、内容、质量与运维文档
├── .github/workflows/ci.yml    # Node 20/22 矩阵：同步检查 + 测试
├── feed.xml                    # Atom feed（由 sync 生成）
├── sitemap.xml                 # 由 sync 生成
├── site.webmanifest
├── robots.txt
├── favicon.ico
├── package.json
├── .editorconfig
├── .gitattributes
└── .nojekyll
```

## 修改内容

- **首页内容**：编辑 `index.html` 中 `#writing`、`#projects`、`#explore` 三个区块（页面顺序为文章 → 项目 → 探索）；`.post-list`、`.explore-list` 与 `.explore-preview` 内部由 `npm run sync` 维护，不要手改
- **文章**：`npm run new -- --slug my-post --title "标题"`，编辑正文后运行 `npm run sync`
- **样式**：编辑 `assets/css/style.css`；token 在 `@layer tokens`，颜色只用 `light-dark()`
- **交互**：编辑 `assets/js/site.js`
- **导航**：顶部导航与页面区块通过 `data-section` 和对应的 `id` 关联

详细约定见 [`docs/content.md`](docs/content.md) 与 [`docs/design-system.md`](docs/design-system.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | 零构建的边界、分层、何时该加构建 |
| [`docs/design-system.md`](docs/design-system.md) | token 表、对比度表、字号/行高/行宽阶梯、组件清单 |
| [`docs/content.md`](docs/content.md) | 新增文章/项目的步骤、元数据契约、同步规则 |
| [`docs/quality.md`](docs/quality.md) | 测试按「防什么事故」组织，CI 与浏览器基线 |
| [`docs/operations.md`](docs/operations.md) | 部署、字体子集重建、404 排查、缓存与隐私 |
| [`docs/decisions/`](docs/decisions/) | ADR：为什么没有构建步骤、为什么单份 `light-dark()` 调色板 |

## 隐私

站点不加载任何第三方脚本、字体或统计服务，不使用 Cookie，也不收集个人数据。
唯一的浏览器存储是 `localStorage` 里的 `site-theme`（值为 `light` / `dark` / `system`），用于记住主题选择。
测试会拦截任何指向非本站域名的运行时资源（GitHub 主页链接除外）。

## 部署

1. 提交并推送改动到 `main`（建议经 PR 让 CI 跑一遍）；
2. 在仓库 **Settings → Pages** 中选择 **Deploy from a branch**；
3. 分支选 `main`，目录选 `/ (root)`；
4. 等待构建完成后访问 <https://ziangdotz.github.io>。

仓库根目录的 `.nojekyll` 会让 GitHub Pages 原样发布静态文件。
