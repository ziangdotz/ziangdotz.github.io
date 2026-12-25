# 系统架构

> 文档类型：Architecture Reference · 读者：维护者 / 贡献者 / 架构评审 · 状态：生效中
>
> 事实来源：`scripts/`、`templates/`、`assets/`、`.github/workflows/`、`tests/site.test.cjs`

## 目录

1. [架构目标与原则](#1-架构目标与原则)
2. [系统上下文](#2-系统上下文)
3. [仓库结构与模块职责](#3-仓库结构与模块职责)
4. [内容到页面的构建链路](#4-内容到页面的构建链路)
5. [数据快照与刷新架构](#5-数据快照与刷新架构)
6. [运行时架构](#6-运行时架构)
7. [关键架构不变量](#7-关键架构不变量)
8. [失败模式与恢复设计](#8-失败模式与恢复设计)
9. [演进与边界](#9-演进与边界)

## 1. 架构目标与原则

`ziangdotz.github.io` 是一个部署在 GitHub Pages 上的个人主页与知识空间。它的架构目标不是追求通用性，而是以尽量小的维护面获得可预测、可审计、可长期运行的交付链路。术语含义见 [`glossary.md`](glossary.md)。

| 原则 | 含义 | 落地方式 |
| --- | --- | --- |
| 静态优先 | 生产环境没有应用服务器、数据库或运行时后端 | 浏览器只请求预生成的 HTML / CSS / JS / XML / JSON / 图片 |
| 零依赖 | 不引入框架、打包器或 npm 依赖 | 生成器、测试与本地服务只用 Node 内置模块；CI 不执行 `npm install` |
| 单一事实来源 | 内容元数据只写一次，派生结果统一生成 | front matter → `sync.cjs` → 页面 / 卡片 / 归档 / sitemap / feed |
| 源与产物分离 | 生成物不进入版本库，避免「改了源文件忘了同步」 | 生成页面与 `_site/` 全部 gitignore，由 CI 每次重建 |
| 渐进增强 | 核心内容在无 JavaScript 时仍可读、可导航 | 服务端已渲染全部卡片；主题、筛选、手风琴、标题滚动、刷新按需增强 |
| 白名单发布 | 只发布访客应该访问的文件 | `scripts/build.cjs` 的 `PUBLISH` 列表与 `publishable()` 过滤 |
| 离线质量门 | 推送 / PR 检查不依赖外网与第三方服务 | 仓库快照是构建输入；`node:test` 对源码与生成产物做静态与本地 HTTP 验证 |
| 可演进 | 当前约束有明确的变更触发条件与 ADR | 见 [`decisions/`](decisions/README.md) 与本文第 9 节 |

## 2. 系统上下文

```text
┌──────────────────────┐        HTTPS 静态请求         ┌──────────────────────────┐
│       访客浏览器       │ ───────────────────────────▶ │  GitHub Pages (CDN)       │
│ HTML / CSS / JS / SVG │ ◀─────────────────────────── │  _site/ 白名单产物          │
└──────────┬───────────┘                              └────────────▲─────────────┘
           │ 仅首次加载本站资产                                    │ Pages artifact
           │ 运行时不再请求第三方 / GitHub                           │
           ▼                                                       │
┌──────────────────────┐    push / PR / schedule     ┌──────────────┴─────────────┐
│ 渐进增强交互 layer     │                              │     GitHub Actions          │
│ 主题 / 筛选 / 动效     │                              │  ci.yml · deploy.yml        │
└──────────────────────┘                              └──────────────┬─────────────┘
                                                                     │ 每次部署前抓取
                                                                     ▼
┌──────────────────────┐     本地或 CI 运行            ┌──────────────────────────┐
│ 维护者本地环境         │ ───────────────────────────▶ │  scripts/ 零依赖 Node 工具  │
│ Node.js ≥ 20          │ ◀─────────────────────────── │  sync / build / serve / …  │
└──────────────────────┘       预览 / 刷新反馈          └──────────────┬─────────────┘
                                                                     │ 生成快照
                                                                     ▼
                                                       ┌──────────────────────────┐
                                                       │ GitHub 公开数据（仅脚本）  │
                                                       │ contributions / repos API  │
                                                       └──────────────────────────┘
```

关键边界：

- **浏览器不直接访问 GitHub API**。贡献日历与仓库信息由 `scripts/contributions.cjs`、`scripts/repos.cjs` 抓取并写入 `assets/data/*.json` 快照；构建时只读快照。
- **GitHub Actions 不向仓库回写**。定时任务只在 runner 工作区刷新快照、重新构建并部署 `_site/`；权限固定为 `contents: read`、`pages: write`、`id-token: write`。
- **本地刷新接口只存在于 `npm run serve`**。生产环境没有 `POST /__refresh` 后端；线上按钮只重读已部署快照并重绘 DOM。

## 3. 仓库结构与模块职责

目标目录与命名标准详见 [`standards/repository.md`](standards/repository.md)。架构上分为五类边界：

| 区域 | 职责 | 是否发布 |
| --- | --- | --- |
| `pages/` | 内容源与页面私有资产：`正文.md`、`page.html`、`img/`、`assets/page.*` | 仅生成的 `index.html` 与页面资产 |
| `assets/` | 站点级共享资源：CSS、JS、字体、图标、数据快照 | 是 |
| `scripts/` | 本地 / CI 工具：渲染、构建、抓取、预览、脚手架 | 否 |
| `templates/` | `npm run new` 使用的源文件骨架 | 否 |
| `docs/`、`tests/`、`.github/` | 工程文档、质量门、协作模板与交付流程 | 否 |
| 根目录入口文档 | `README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md` | 否 |

目录职责、命名与商用级治理基线的完整约束见 [`standards/repository.md`](standards/repository.md) 与 [ADR 0003](decisions/0003-docs-and-repository-governance.md)。

### 3.1 运行时资源

```text
浏览器
  ├── HTML 页面（index / 404 / writing / explore / projects / pages/**/index.html）
  │     ├── 内联 <svg> sprite（每页所需图标）
  │     ├── 内联主题引导脚本（首次绘制前应用主题）
  │     └── <link> / <script defer> 根绝对路径引用共享 CSS、字体与 site.js
  ├── assets/css/style.css
  │     └── @layer tokens → base → components → pages → utilities → overrides
  ├── assets/js/site.js（IIFE）
  │     └── 主题 / 导航高亮 / 年份 / Hero 聚光 / 探索手风琴 / 标题滚动 / 归档筛选 / 贡献卡刷新
  └── 静态元文件与快照
        ├── sitemap.xml / feed.xml / robots.txt / site.webmanifest
        └── assets/data/*.json（CSS / JS 同源读取，不跨域）
```

### 3.2 脚本模块

| 模块 | 角色 | 关键输入 / 输出 |
| --- | --- | --- |
| `scripts/lib/articles.cjs` | 内容发现与规范化核心 | 读取 `pages/`，解析 front matter，导出集合常量、`COVER_RATIOS`、URL 规则、facets / search 归一化、`SITE_UPDATED` |
| `scripts/lib/markdown.cjs` | 内置 Markdown 渲染器 | 输入 Markdown 文本，输出转义后的 HTML；生成稳定标题 id |
| `scripts/lib/html.cjs` | 共享转义 | `escapeHtml` / `escapeXml` |
| `scripts/lib/http.cjs` | 抓取用 HTTPS 客户端 | 支持显式 `HTTPS_PROXY` / `ALL_PROXY` 与系统代理；只被快照脚本使用 |
| `scripts/sync.cjs` | 生成器主编排 | 渲染内容页、首页 `sync:` 区域、三个归档页、sitemap、feed；`--check` 仅校验漂移 |
| `scripts/build.cjs` | 构建入口 | 先运行 `sync`，再清空并按 `PUBLISH` 白名单复制到 `_site/`；没有页面时失败 |
| `scripts/new.cjs` | 内容脚手架 | 读取 `templates/*`，校验标题与目录冲突，创建目录与源文件后调用同步 |
| `scripts/contributions.cjs` | 贡献快照抓取 | 解析 GitHub contributions HTML → `assets/data/contributions.json`；失败不覆盖旧快照 |
| `scripts/repos.cjs` | 仓库快照抓取 | 读取公开仓库与最新 commit SHA / 26 周参与度 → `assets/data/repos.json`；字段白名单与失败保留策略 |
| `scripts/serve.cjs` | 本地预览服务 | 仅绑定 `127.0.0.1`；静态服务 + 受保护的 `POST /__refresh`；导出守卫函数供测试 |

模块依赖方向保持单向：

```text
new.cjs ───────────────▶ sync.cjs ─────────▶ lib/articles.cjs ──▶ lib/markdown.cjs ──▶ lib/html.cjs
build.cjs ─────────────▶ sync.cjs
contributions.cjs ─────▶ lib/http.cjs
repos.cjs ─────────────▶ lib/http.cjs
serve.cjs ─────────────▶ 子进程调用 contributions → repos → sync → build
tests/site.test.cjs ───▶ exports / files / local server（不访问外网）
```

## 4. 内容到页面的构建链路

### 4.1 生成阶段（`npm run sync`）

```text
pages/notes&writing/*/正文.md ─┐
pages/explore&experiments/*/page.html ─┤
index.html（sync 区间外手写） ─────────┼─▶ scripts/sync.cjs
assets/data/contributions.json ────────┤        │
assets/data/repos.json ────────────────┘        ├─▶ pages/**/index.html（文章套共享壳；探索只生成 head + 自有 body）
                                                   ├─▶ writing.html / explore.html / projects.html
                                                   ├─▶ index.html 的 sync: 区间
                                                   ├─▶ sitemap.xml / feed.xml
                                                   └─▶ 页面元信息、JSON-LD、内联封面 SVG
```

`sync` 的核心契约：

- **共享壳只写一次，探索详情页独立布局**：`renderShell()` 为文章、归档等共享页面统一生成页头、页脚、导航、sprite 与主题引导脚本；探索详情页使用 `layout: 'bare'`，只生成共享 `<head>`（元信息、主题引导、样式与脚本），`<body>` 完全来自 `page.html`，不含全站 header/footer。页面内全部资源使用根绝对路径 `/assets/...`，内容页位于三层目录也不会数错 `../`。
- **内容集合按目录发现**：`pages/notes&writing/*/正文.md` 为文章，`pages/explore&experiments/*/page.html` 为探索页；目录名必须与 front matter 的 `title` 完全一致，否则构建失败。
- **URL 规则稳定**：目录名作为 URL 段，中文按 `encodeURI` 编码，`&` 显式编码为 `%26`，避免在 `href` 中被误判为查询串起点。
- **首页与归档同源**：首页卡片与三个归档页都由同一批已解析条目生成；首页只取前 N 项（文章 4、项目 4、探索 5），仅当总数超过上限时生成「查看全部」链接。
- **无漂移校验**：`npm run check:sync` 会逐文件比对全部生成物与当前源数据，不写文件、不联网；CI 与部署流程都会运行它确认生成器幂等。

### 4.2 派生内容边界

| 输入 | 派生位置 | 说明 |
| --- | --- | --- |
| 文章 `正文.md` | `pages/notes&writing/<标题>/index.html`、首页 `.post-list`、`writing.html`、`feed.xml`、`sitemap.xml` | 元信息来自 front matter；正文由内置 Markdown 渲染 |
| 探索 `page.html` | `pages/explore&experiments/<标题>/index.html`、首页探索手风琴、`explore.html`、`sitemap.xml` | 输入是自定义整页 `<body>`；生成器只补 `<head>`（meta / 主题 / 样式 / 脚本），不注入全站 header/footer；页面私有 `assets/page.css` / `page.js` 自动注入；可选 `link:` 让首页与归档卡片在新标签页打开外部地址，本地页面仍生成 |
| `assets/data/contributions.json` | 首页 Hero 贡献卡 | 每次部署（push / 手动 / 定时）与本地刷新都会更新快照，浏览器只读同源 JSON |
| `assets/data/repos.json` | 首页项目卡、`projects.html` | 只收录公开、非 fork 仓库；归档仓库排最后；描述行显示最新 commit 短编号 |
| 首页 `index.html` | 仅 `<!-- sync:... -->` 区间 | 手写源文件不允许整页重写；区块顺序为文章 → 项目 → 探索 |

首页预览上限、归档筛选、URL 参数、无 JS 降级与归档返回入口属于内容契约，详见 [`content.md`](content.md) 与 [`design-system.md`](design-system.md) 的「归档页与筛选」。详情页（文章与探索）不再有返回归档的 label。

### 4.3 发布阶段（`npm run build`）

```text
sync（渲染）
   │
   ▼
清空并重建 _site/（防止已删除页面残留）
   │
   ├─ 顶层白名单：index.html、404.html、writing.html、explore.html、projects.html、
   │              feed.xml、sitemap.xml、robots.txt、favicon.ico、site.webmanifest、.nojekyll
   ├─ assets/：完整复制
   └─ pages/：递归复制，但过滤 正文.md、page.html、其他 *.md 与 dotfile
   │
   ▼
统计 HTML 页数；为 0 则构建失败，拒绝发布空站
```

白名单机制意味着新增顶层公开文件时必须同步更新 `scripts/build.cjs` 的 `PUBLISH`，否则它不会进入 `_site/`；新增非公开开发文件则默认安全。

### 4.4 交付流水线

| 工作流 | 触发 | 步骤 | 质量意义 |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | `push` 到 `main`、`pull_request` | Node 20 / 22 矩阵：`npm run build` → `npm test` → `npm run check:sync` | 在合并前发现跨 Node 版本、全新检出与生成器漂移问题 |
| `.github/workflows/deploy.yml` | `push` 到 `main`、`schedule` 每 6 小时、`workflow_dispatch` | 每次部署都先抓取快照（失败仅 warning，回退已提交快照）→ `sync` → `build` → `test` → `check:sync` → 上传 `_site/` → 部署 Pages | 任何测试或幂等校验失败都不会发布；快照抓取失败仍用已提交数据部署 |

部署只上传 `_site/`，因此 `scripts/`、`tests/`、`docs/`、`templates/`、`.github/` 与 `.git/` 不会出现在公网。

## 5. 数据快照与刷新架构

### 5.1 快照

| 快照 | 生产者 | 消费者 | 失败策略 |
| --- | --- | --- | --- |
| `assets/data/contributions.json` | `npm run contributions` / 本地 `POST /__refresh` / 每次 Pages 部署的刷新步骤 | `sync.cjs`、`site.js` 线上重绘 | 无有效输出不写文件，保留旧快照；GitHub 标记变化会显式解析失败 |
| `assets/data/repos.json` | `npm run repos` / 本地 `POST /__refresh` / 每次 Pages 部署的刷新步骤 | `sync.cjs`、`site.js` 重绘 commit 链接 | 仓库列表失败保留旧快照；单个 commit 抓取失败沿用上一份 SHA |

快照格式固定、可读、可 diff：`contributions.json` 一天一行、LF、末尾换行；`repos.json` 只保存卡片字段，commit 必须为 40 位小写十六进制 SHA 或空串。

### 5.2 本地刷新与线上刷新

- **本地 `npm run serve`**：`POST /__refresh` 串行运行 `contributions → repos → sync → build`；服务只监听 `127.0.0.1`，校验回环 `Host`、`Origin` 与 `Sec-Fetch-Site` 同源、仅接受 POST、并发返回 409、失败返回 502 并保留快照。成功后前端以 `no-store` 重读两份快照并重绘贡献卡与项目卡。
- **线上 GitHub Pages**：没有后端，按钮只以同源相对路径读取已部署快照并重绘 DOM；新数据由每次部署与每 6 小时定时刷新在 runner 中抓取后带到静态文件里。`site.js` 不包含 `http(s)://` 字面量，也不访问 GitHub。

## 6. 运行时架构

### 6.1 CSS

单一样式表 `assets/css/style.css` 以级联层控制优先级：`tokens`（变量与主题颜色）→ `base`（重置与可访问性基线）→ `components`（可复用 UI）→ `pages`（页面模式）→ `utilities`（布局与工具类）→ `overrides`（响应式、粗指针、减少动效、强制颜色）。物理书写顺序允许把 utilities 放在 components 之前，但实际优先级只由 `@layer` 声明决定。规范详见 [`design-system.md`](design-system.md)。

### 6.2 JavaScript

`assets/js/site.js` 是单个 IIFE，按职责划分初始化函数并在 `DOMContentLoaded` 挂载：

- `applyTheme` / `initTheme`：两态主题 + Shift 恢复跟随系统；首屏前由内联引导脚本避免闪烁；
- 导航高亮、年份、Hero 聚光、探索手风琴、单行标题滚动；
- `initArchiveFilters()`：基于服务端已渲染卡片的原地筛选与 URL 同步；
- `initContributionRefresh()`：本地 / 线上同源快照刷新与 DOM 重绘。

所有增强都以「无 JS 仍可用」为前提：按钮初始 `hidden`、筛选工具栏初始 `hidden`、文章卡片与详情链接已经存在于 HTML 中。

## 7. 关键架构不变量

以下约束由 `tests/site.test.cjs` 或流程强制保证，修改实现时必须保持：

1. **共享页面壳一致与探索独立布局**：首页 / 404 / 文章 / 归档归一化后的 header / footer 一致；探索详情页不得包含全站 header/footer 或 sprite 注入，`<body>` 来自 `page.html`；所有页面主题引导脚本一致，每页唯一 `h1` 与唯一 `id`。
2. **元数据完整**：可索引页具备 canonical、OG / Twitter 元信息、JSON-LD、manifest 与图标；`sitemap.xml` 覆盖全部可索引页；`feed.xml` 与文章 front matter 一致。
3. **源与产物隔离**：`_site/`、生成页面、归档页、sitemap、feed 不提交；`build` 仅按白名单发布。
4. **样式契约**：调色板只定义一次且使用 `light-dark()`；`@layer` 顺序与层归属固定；`components` 层不写死颜色；字号 / 行高来自 token；对比度满足契约。
5. **交互契约**：粗指针触控目标 ≥44px；筛选 / 手风琴 / 主题切换可键盘操作；`prefers-reduced-motion` 与 `forced-colors` 有降级；`site.js` 无 `console.*` 与 URL 字面量。
6. **离线与隐私**：运行时资源只指向本站白名单；测试与构建不访问外网；唯一浏览器存储为 `localStorage['site-theme']`。
7. **本地服务防护**：仅回环地址、同源校验、方法限制、并发锁、路径穿越与 dotfile 防护。
8. **文档与治理可验证**：正式文档带元信息、相对链接可解析、`docs/README.md` 覆盖全部正式文档；`CHANGELOG.md` 含 `Unreleased`；协作与安全基线文件齐全（`tests/site.test.cjs` 文档检查）。

## 8. 失败模式与恢复设计

| 失败场景 | 系统行为 | 恢复手段 |
| --- | --- | --- |
| front matter 缺字段 / 目录名与 `title` 不一致 | `listArticles` / `listExplore` 抛错，`sync` / `build` 失败 | 修正源文件 front matter 或目录名后重跑 |
| 生成产物与源不一致 | `npm run check:sync` 失败；测试在构建后的工作树校验 | 本地运行 `npm run sync` 并提交源变更；不要手改生成物 |
| 渲染出 0 个 HTML 页 | `build.cjs` 直接以非零退出 | 检查 `pages/` 与 `sync` 输出 |
| GitHub 抓取失败 / 页面结构变化 | 抓取脚本不写文件或保留上一个有效值；部署输出 warning 并继续使用已提交快照 | 按 `operations.md` 离线解析或本地刷新后更新快照 |
| 本地刷新被跨源访问 | `serve.cjs` 返回 403/405/409，且只绑定 loopback | 从 `127.0.0.1` 打开页面；检查代理与来源头 |
| 测试失败 | CI 阻断合并；部署工作流阻断发布 | 按 `quality.md` 的失败处理表定位，不绕过质量门 |
| 新顶层资源未被发布 | 页面请求 404 | 评估是否公开；公开则加入 `PUBLISH`，私有则不要放根目录 |

## 9. 演进与边界

当前架构明确的扩展点与触发条件：

1. **引入打包器 / 预处理器**：当出现多语言模板重复、CSS 模块化或资源哈希 / 代码分割 / 旧浏览器语法降级需求时，再重新评估（见 [ADR 0001](decisions/0001-no-build.md)）。
2. **拆分样式或脚本**：单文件 `style.css` / `site.js` 在可维护性下降前保持集中；若拆分，必须同步更新 `sync` 的引入路径、设计系统文档与测试。
3. **新增集合或独立详情页**：更新 `scripts/lib/articles.cjs` 的集合配置、`sync.cjs` 的渲染与 sitemap 生成、首页区块契约、测试与文档。
4. **新增公开顶层文件**：必须同时评估 404 / 缓存 / 隐私影响，并更新 `scripts/build.cjs` 白名单与测试。
5. **替换主题 / 数据方案**：遵循 ADR 流程，记录背景、替代方案与迁移成本；不要只改实现不更新契约。

架构决策记录见 [`decisions/README.md`](decisions/README.md)。当前有效决策：[0001 零依赖生成脚本](decisions/0001-no-build.md)、[0002 单份 `light-dark()` 调色板](decisions/0002-light-dark-tokens.md)、[0003 分层文档与仓库治理](decisions/0003-docs-and-repository-governance.md)、[0004 探索详情页独立布局](decisions/0004-explore-bare-layout.md)、[0005 本地刷新服务与静态快照边界](decisions/0005-local-refresh-service.md)。
