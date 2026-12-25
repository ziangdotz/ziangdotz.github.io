# ziangdotz.github.io

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea44f?logo=github)](https://ziangdotz.github.io)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/runtime%20dependencies-0-2ea44f)](#技术选型)

> 个人主页与知识空间：原生 HTML / CSS / JavaScript 的纯静态站点，零运行时依赖，由零依赖 Node 脚本在 CI 中构建并部署到 GitHub Pages。

🔗 <https://ziangdotz.github.io>

## 目录

- [项目概览](#项目概览)
- [快速开始](#快速开始)
- [命令速查](#常用命令)
- [内容写作](#内容写作)
- [目录结构](#目录结构)
- [技术选型](#技术选型)
- [文档](#文档)
- [质量与安全](#质量与安全)
- [部署](#部署)
- [贡献与许可](#贡献与许可)

## 项目概览

这是一个面向长期维护的个人站点，而不是一次性页面模板。它同时承担三种角色：

- **个人主页**：首屏 Hero、GitHub 贡献概览、文章 / 项目 / 探索三个内容入口；
- **内容系统**：文章与探索页只写源文件（`正文.md` / `page.html` + front matter），构建时生成独立页面、首页卡片、归档页、sitemap 与 Atom feed；探索详情页为独立布局，只复用生成的 `<head>`（元信息 / 主题 / 样式 / 脚本），`<body>` 由 `page.html` 自定义，不再套全站 header/footer，也没有页内 footer 或返回 label；
- **可验证的静态工程**：设计系统、内容契约、安全边界与部署流程都由零依赖 Node 测试自动守护。

核心能力：

- **零运行时依赖**：浏览器只加载原生 HTML、CSS 与 JavaScript；构建脚本只用 Node 内置模块，CI 无需 `npm install`
- **单一事实来源**：文章 / 探索的 front matter 是标题、摘要、日期、标签等元数据的唯一来源，自动派生页面、卡片、归档索引、`sitemap.xml`、`feed.xml` 与分享元信息
- **归档与渐进增强**：首页只预览前 N 项（文章 4、项目 4、探索 5），完整内容由 `/writing.html`、`/projects.html`、`/explore.html` 承载；支持标签、搜索、项目语言 / 状态筛选并同步 URL，禁用 JavaScript 时全部卡片仍可直接浏览；探索卡片在新标签页打开，可在 `page.html` front matter 用 `link:` 配置为外部跳转
- **双态主题**：单份 `light-dark()` 调色板，跟随系统并记忆手动选择；点图标在浅色与深色间切换，Shift + 点击恢复跟随系统
- **可访问性与性能预算**：语义化 HTML、键盘可操作、粗指针 ≥44px 触控目标、减少动效与强制颜色降级；字体仅保留拉丁子集（约 72 KB），中文使用系统字体
- **隐私优先**：无第三方脚本、字体、统计或 Cookie；仅用 `localStorage` 保存主题偏好
- **自动化交付**：推送即触发构建、测试与部署；每次部署（push / 手动 / 每 6 小时定时）前都会刷新 GitHub 贡献与仓库快照并直接发布，不向仓库回写生成物或快照

## 快速开始

环境要求：**Node.js ≥ 20**。项目没有 npm 依赖，不需要也不要执行 `npm install`。

```bash
# 本地构建并生成 _site/
npm run build

# 启动本地预览服务器（仅监听 127.0.0.1:8000）
npm run serve

# 运行全部自动化检查
npm test
```

然后访问 <http://127.0.0.1:8000/>（读取仓库根目录）或 <http://127.0.0.1:8000/_site/>（读取发布产物）。不要直接双击 HTML 文件，根绝对路径与主题脚本需要 HTTP 环境。

`npm run serve` 是零依赖的本地服务（替代 `python -m http.server`），额外提供 `POST /__refresh`：
首页贡献卡刷新按钮在本地会调用它依次运行 `contributions → repos → sync → build`，随后同源重读快照并重绘贡献卡与项目卡的最新提交链接。线上纯静态部署时，按钮只重读已部署快照并重绘，新数据随每次部署与每 6 小时定时刷新更新。

### 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 渲染全部页面并收集发布产物到 `_site/`（CI 与部署使用） |
| `npm run serve` | 本地预览服务器（`127.0.0.1:8000`，`--port` 或 `PORT` 可改端口）与贡献刷新接口 |
| `npm test` | 运行全部检查（`node --test`，零依赖） |
| `npm run new -- --title "<标题>"` | 创建新文章目录与 `正文.md` |
| `npm run new -- --title "<标题>" --explore` | 创建新探索页目录与 `page.html` |
| `npm run sync` | 只执行渲染步骤（不收集 `_site/`），本地迭代时用 |
| `npm run contributions` | 抓取 GitHub 贡献日历，更新 `assets/data/contributions.json` |
| `npm run repos` | 抓取公开仓库列表与各仓库最新 commit 编号，更新 `assets/data/repos.json` |
| `npm run check:sync` | 检查生成器是否幂等（产物是否已是最新，不写文件） |

## 内容写作

写一篇新文章：

```bash
npm run new -- --title "文章标题" --summary "摘要" --category "分类" --tags "标签" --minutes 6 --kicker "Notes / topic"
```

编辑 `pages/notes&writing/文章标题/正文.md`，然后 `git push`。GitHub Actions 会渲染 Markdown、生成页面并部署，生成结果不提交到仓库。

写一个探索页：

```bash
npm run new -- --title "探索标题" --explore --summary "摘要" --tag "主题" --kicker "Explore / topic"
```

示例命令保持单行，PowerShell、Bash 与 CI 均可直接运行；在 POSIX shell 中确需换行时用行尾 `\` 续行。完整的内容模型、front matter 字段、Markdown 支持范围、数据快照契约与资源命名规则见 [`docs/content.md`](docs/content.md)；统一术语见 [`docs/glossary.md`](docs/glossary.md)。

## 目录结构

```text
.
├── index.html                       # 首页源文件（仅 sync: 区间由生成器维护）
├── 404.html                         # 404 页面（全部使用根绝对路径）
├── writing.html / explore.html / projects.html  # 根级归档页（构建产物，不提交）
├── pages/                           # 内容源：一个 item 一个目录，目录名即标题
│   ├── notes&writing/               #   文章：正文.md + img/ + 生成的 index.html
│   └── explore&experiments/         #   探索：page.html + assets/ + img/ + 生成的 index.html
├── templates/
│   ├── article.md                   # 新文章模板（npm run new 读取并替换 front matter）
│   └── explore.html                 # 探索页模板
├── scripts/
│   ├── new.cjs                      # 读取模板创建文章或探索页，随后同步
│   ├── sync.cjs                     # 渲染 Markdown、生成页面 / 归档页 / 首页卡片 / sitemap / feed
│   ├── build.cjs                    # 运行 sync，并按白名单收集可发布文件到 _site/
│   ├── contributions.cjs            # 抓取 GitHub 贡献日历 → assets/data/contributions.json
│   ├── repos.cjs                    # 抓取公开仓库列表与最新 commit → assets/data/repos.json
│   ├── serve.cjs                    # 本地预览服务器 + POST /__refresh
│   └── lib/
│       ├── articles.cjs             # 内容发现、front matter、URL 规则、facets / 搜索归一化
│       ├── markdown.cjs             # 内置 Markdown 渲染器（零依赖）
│       ├── html.cjs                 # 共享转义
│       └── http.cjs                 # 抓取脚本共用的 HTTPS GET（支持代理）
├── assets/
│   ├── css/style.css                # 全站样式（@layer 分层 + token + 组件 + 页面）
│   ├── js/site.js                   # 主题、导航、Hero、探索、标题滚动、归档筛选、贡献刷新
│   ├── data/contributions.json      # GitHub 贡献快照
│   ├── data/repos.json              # 公开仓库与最新 commit 快照
│   ├── fonts/                       # Inter 拉丁子集及许可证
│   └── img/                         # 图标与社交预览图
├── tests/site.test.cjs              # 链接、元信息、布局、对比度、安全与预算检查
├── docs/                            # 架构、设计、内容、质量、运维、安全与规范文档
│   ├── README.md                    # 文档中心、所有权复核与阅读路径
│   ├── architecture.md              # 系统架构与数据流
│   ├── design-system.md             # 设计系统与组件规范
│   ├── content.md                   # 内容模型、编辑规范与快照契约
│   ├── glossary.md                  # 统一术语表
│   ├── quality.md                   # 质量策略与测试矩阵
│   ├── operations.md                # 发布、运维与故障处理手册
│   ├── contributing.md              # 开发与协作规范
│   ├── security.md                  # 安全、隐私与供应链说明
│   ├── standards/                   # 仓库排布与文档写作标准
│   └── decisions/                   # ADR（架构决策记录）
├── .github/
│   ├── ISSUE_TEMPLATE/              # 缺陷 / 改进 Issue 表单与安全入口
│   ├── workflows/
│   │   ├── ci.yml                   # Node 20 / 22 矩阵：build + test
│   │   └── deploy.yml               # 推送 main / 定时 / 手动：刷新 → build → test → 部署 Pages
│   ├── CODEOWNERS                   # 默认评审所有者
│   ├── dependabot.yml               # 仅 github-actions 月度更新
│   └── pull_request_template.md     # PR 自检模板
├── CONTRIBUTING.md                  # 贡献入口（指向 docs/contributing.md）
├── CODE_OF_CONDUCT.md               # 协作行为准则与报告渠道
├── SECURITY.md                      # 安全问题与隐私披露入口
├── CHANGELOG.md                     # Keep a Changelog 风格变更记录
├── site.webmanifest
├── robots.txt
├── favicon.ico
├── package.json
├── .editorconfig
├── .gitattributes
├── .gitignore
└── .nojekyll
```

生成结果（`pages/**/index.html`、`writing.html`、`explore.html`、`projects.html`、`sitemap.xml`、`feed.xml`、`_site/`）全部由 `npm run build` 产生并已 gitignore；**不要手改生成结果，也不要提交它们**。仓库只保存源文件与质量门。

目录职责、命名约定与新增文件放置规则见 [`docs/standards/repository.md`](docs/standards/repository.md)。

## 技术选型

- **无框架、无打包器、无运行时依赖**：原生 HTML / CSS / JavaScript，构建脚本是普通 Node 脚本（仅内置模块）。
- **单一样式表 + 单一脚本**：`assets/css/style.css` 用 `@layer` 分层，`assets/js/site.js` 是 IIFE；通过自动化测试与设计系统约束控制复杂度，而不是通过依赖控制。
- **静态生成 + 白名单发布**：`scripts/build.cjs` 只把白名单内的公开文件收集到 `_site/`，源文件、脚本、测试、文档与模板不会进入部署产物。
- **渐进增强**：核心内容与导航在无 JavaScript 时可用；筛选、主题切换、手风琴、标题滚动与刷新交互在脚本接管后增强。
- **零依赖测试**：`node:test` 覆盖链接、元信息、共享布局、设计 token、对比度、本地服务与安全边界；推送与 PR 均可离线运行。

设计取舍与演进触发条件见 [`docs/decisions/`](docs/decisions/README.md) 与 [`docs/architecture.md`](docs/architecture.md)。

## 文档

完整文档地图、所有权与阅读路径见 [`docs/README.md`](docs/README.md)；术语统一见 [`docs/glossary.md`](docs/glossary.md)，公开变更记录见 [`CHANGELOG.md`](CHANGELOG.md)。

| 文档 | 内容 |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | 系统上下文、模块边界、构建与部署链路、派生内容与演进策略 |
| [`docs/design-system.md`](docs/design-system.md) | 级联层、token、对比度、组件、页面模式、响应式与可访问性规范 |
| [`docs/content.md`](docs/content.md) | 内容模型、目录命名、front matter 契约、Markdown 支持、归档与筛选口径、快照契约 |
| [`docs/glossary.md`](docs/glossary.md) | 内容、构建、设计与协作术语的统一含义 |
| [`docs/quality.md`](docs/quality.md) | 质量策略、测试矩阵、CI 质量门、手动检查与失败处理 |
| [`docs/operations.md`](docs/operations.md) | 发布、回滚、定时刷新、字体与图标维护、缓存、404 与故障手册 |
| [`docs/contributing.md`](docs/contributing.md) | 本地开发、提交规范、评审清单与完成定义 |
| [`docs/security.md`](docs/security.md) | 安全模型、隐私边界、供应链与漏洞披露 |
| [`docs/standards/repository.md`](docs/standards/repository.md) | 目录架构、职责边界、命名规范、商用级仓库基线与文件放置决策 |
| [`docs/standards/documentation.md`](docs/standards/documentation.md) | 文档分类、写作规范、评审与生命周期 |
| [`docs/decisions/`](docs/decisions/README.md) | ADR 索引与模板 |
| [`CHANGELOG.md`](CHANGELOG.md) | 重要用户可见变更、工程基线与文档体系版本记录 |

## 质量与安全

- 提交与 PR 由 `.github/workflows/ci.yml` 在 Node 20 / 22 上执行 `npm run build`、`npm test` 与 `npm run check:sync`。
- `main` 的每次部署由 `.github/workflows/deploy.yml` 执行：刷新快照（失败回退到已提交快照）→ 构建 → 测试 → 幂等校验 → 上传 `_site/` 并发布 Pages。
- `npm test` 同时校验页面链接与锚点、文档相对链接与标题锚点、正式文档元信息与长文档目录、文档引用的 `npm run` 命令、文档地图覆盖、`CHANGELOG.md`、`package.json` 许可字段与 `.github/` 协作基线，防止文档与目录漂移。
- 安全与隐私边界见 [`docs/security.md`](docs/security.md)；本地安全披露方式见 [`SECURITY.md`](SECURITY.md)。

## 部署

由 GitHub Actions 构建并发布（`.github/workflows/deploy.yml`）：

1. 提交并推送改动到 `main`（建议经 PR 让 CI 跑一遍）；
2. 在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**；
3. 推送 `main`、手动运行 `Deploy` 或每 6 小时（`cron: '23 */6 * * *'`）触发时，Actions 依次执行：刷新 GitHub 快照（`contributions` / `repos`，失败仅 warning 并保留已提交快照）→ `npm run sync` → `npm run build` → `npm test` → `npm run check:sync` → 上传 `_site/` 为 Pages artifact 并部署；
4. 部署任务（含定时）同样不向仓库提交任何改动；快照更新只发生在 runner 工作区，发布产物直接使用最新数据；
5. 等待工作流完成后访问 <https://ziangdotz.github.io>。

回滚、缓存、字体子集重建与发布后自检见 [`docs/operations.md`](docs/operations.md)。

## 贡献与许可

- 参与开发前请阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md)、[`docs/contributing.md`](docs/contributing.md)、[`docs/standards/repository.md`](docs/standards/repository.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。
- 缺陷 / 改进建议请使用 `.github/ISSUE_TEMPLATE/` 对应表单；提交 PR 前按 [`.github/pull_request_template.md`](.github/pull_request_template.md) 自检。
- 面向访客的行为变化请同步 [`CHANGELOG.md`](CHANGELOG.md) 的 `Unreleased`；新增或重命名文档时同步 [`docs/README.md`](docs/README.md) 并运行 `npm test`。
- 安全问题请按 [`SECURITY.md`](SECURITY.md) 私下报告，不要在公开 issue 中披露细节。
- 许可证：当前仓库尚未声明开源许可证（未添加 `LICENSE`，`package.json` 标记为 `UNLICENSED`）。在明确授权前，默认保留所有权利；如需复用代码或内容，请先联系维护者。许可证决定见 [ADR 0003](docs/decisions/0003-docs-and-repository-governance.md)。
