# 仓库架构与目录排布规范

> 文档类型：Repository Standard · 读者：所有贡献者 · 状态：生效中
>
> 事实来源：仓库根目录结构、`scripts/build.cjs`、`.gitignore`、`.editorconfig`、`package.json`、`tests/site.test.cjs`

本规范定义仓库的目录职责、命名规则、产物边界与文件放置决策。目标是让仓库在长期演进中保持可预测：打开任意目录就能判断它是否应该提交、是否会被发布、由谁维护。

## 目录

1. [排布原则](#1-排布原则)
2. [目标目录树](#2-目标目录树)
3. [目录职责与依赖边界](#3-目录职责与依赖边界)
4. [命名规范](#4-命名规范)
5. [哪些是源文件，哪些是产物](#5-哪些是源文件哪些是产物)
6. [文件放置决策](#6-文件放置决策)
7. [拆分与扩展准则](#7-拆分与扩展准则)
8. [目录变更检查清单](#8-目录变更检查清单)
9. [商用级仓库基线](#9-商用级仓库基线)
10. [目录准入与反模式](#10-目录准入与反模式)

## 1. 排布原则

1. **按生命周期分区**：源文件、生成物、部署产物、工程资料各自有明确边界，绝不混放。
2. **按领域而不是按技术细节分层**：`pages/` 按集合分目录；`assets/` 按资源类型分目录；`scripts/lib/` 放共享库；`docs/` 按文档类型分目录。
3. **一个内容项一个目录**：文章 / 探索页的源文件、图片、页面级样式脚本放在同一目录，目录名即标题与 URL 段。
4. **生成物不进入版本库**：任何能由脚本重新生成的文件都不提交；需要时由 `npm run build` 现场生成。
5. **最小公开面**：只发布访客真正需要的文件；开发资料、测试、脚本、模板默认不进入 `_site/`。
6. **稳定路径优先**：顶层目录和公开 URL 一旦发布就视为兼容接口；重命名需同步更新文档、测试、白名单与重定向策略。
7. **无必要不嵌套**：文档、测试等小型目录保持扁平；只有形成明确集合（如 ADR、规范）时才建子目录。

## 2. 目标目录树

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml            # 缺陷报告表单
│   │   ├── feature_request.yml       # 改进建议表单
│   │   └── config.yml                # 安全与文档联系入口
│   ├── workflows/
│   │   ├── ci.yml                    # Node 20/22：build + test + check:sync
│   │   └── deploy.yml                # main / schedule / manual：刷新 → build → test → check:sync → Pages
│   ├── CODEOWNERS                    # 默认评审所有者
│   ├── dependabot.yml                # 仅 github-actions 月度更新
│   └── pull_request_template.md      # PR 自检模板
├── assets/
│   ├── css/style.css                 # 全站唯一共享样式表
│   ├── data/
│   │   ├── contributions.json        # GitHub 贡献快照
│   │   └── repos.json                # 公开仓库与 commit 快照
│   ├── fonts/
│   │   ├── InterVariable.woff2       # 拉丁子集字体
│   │   └── OFL.txt                   # 字体许可证
│   ├── img/                          # 站点级图标、icon.svg 母版与预览图
│   └── js/site.js                    # 全站唯一共享脚本（IIFE）
├── docs/
│   ├── README.md                     # 文档中心、治理矩阵与阅读路径
│   ├── architecture.md               # 系统架构
│   ├── design-system.md              # 设计系统规范
│   ├── content.md                    # 内容模型、front matter 与快照契约
│   ├── glossary.md                   # 统一术语表
│   ├── quality.md                    # 质量策略与测试矩阵
│   ├── operations.md                 # 运维手册
│   ├── contributing.md               # 开发与协作规范
│   ├── security.md                   # 安全与隐私说明
│   ├── standards/
│   │   ├── repository.md             # 本文件
│   │   └── documentation.md          # 文档写作标准
│   └── decisions/
│       ├── README.md                 # ADR 索引
│       ├── TEMPLATE.md               # ADR 模板
│       └── NNNN-<slug>.md            # 架构决策记录
├── pages/
│   ├── notes&writing/<标题>/
│   │   ├── 正文.md                   # 文章源文件
│   │   ├── img/                      # 文章私有图片
│   │   └── index.html                # 生成产物（忽略）
│   └── explore&experiments/<标题>/
│       ├── page.html                 # 探索页源（独立 body 结构 + front matter）
│       ├── assets/                   # 可选 page.css / page.js
│       ├── img/                      # 页面私有图片
│       └── index.html                # 生成产物（忽略）
├── scripts/
│   ├── build.cjs
│   ├── contributions.cjs
│   ├── new.cjs
│   ├── repos.cjs
│   ├── serve.cjs
│   ├── sync.cjs
│   └── lib/
│       ├── articles.cjs
│       ├── html.cjs
│       ├── http.cjs
│       └── markdown.cjs
├── templates/
│   ├── article.md
│   └── explore.html
├── tests/site.test.cjs               # 零依赖 node:test 质量门
├── index.html                        # 首页源文件（仅 sync 区间自动维护）
├── 404.html                          # 404 页面（根绝对路径）
├── CONTRIBUTING.md                   # GitHub 贡献入口
├── CODE_OF_CONDUCT.md                # 协作行为准则与报告渠道
├── SECURITY.md                       # 安全披露入口
├── CHANGELOG.md                      # Keep a Changelog 风格变更记录
├── README.md                         # 项目入口与命令速查
├── package.json                      # 零依赖脚本、Node 版本与 UNLICENSED 声明
├── .editorconfig / .gitattributes / .gitignore / .nojekyll
├── site.webmanifest / robots.txt / favicon.ico
└── 生成产物（均不提交，已 gitignore）：writing.html、explore.html、projects.html、sitemap.xml、feed.xml、_site/
```

## 3. 目录职责与依赖边界

| 区域 | 允许内容 | 禁止内容 | 发布 |
| --- | --- | --- | --- |
| `pages/` | 内容源、页面私有图片与 `page.css` / `page.js` | 站点级脚本、共享组件、文档、测试 | 仅生成页与页面资产 |
| `assets/css/` | 全站共享样式；新增样式应优先扩展现有层与组件 | 页面专属样式（应放 `pages/**/assets/`） | 是 |
| `assets/js/` | 全站共享交互脚本 | 页面专属逻辑（应放 `pages/**/assets/page.js`）、外链或 secrets | 是 |
| `assets/data/` | 可提交的确定性 JSON 快照 | 临时抓取产物、个人敏感信息 | 是 |
| `assets/fonts/`、`assets/img/` | 公共字体与品牌 / 预览资源 | 未压缩源字体、设计稿源文件 | 是 |
| `scripts/` | 构建、抓取、脚手架、本地服务；共享逻辑放 `lib/` | 运行时浏览器代码、测试断言 | 否 |
| `scripts/lib/` | 无副作用、可复用、可被多个脚本或测试 require 的模块 | CLI 入口、直接读写仓库的命令式流程 | 否 |
| `templates/` | 新内容骨架，供 `new.cjs` 读取（探索模板正文占位符由脚手架替换） | 带 head / doctype 的完整页面（head 由 `renderShell` 生成） | 否 |
| `tests/` | `node:test` 测试与测试辅助函数 | 依赖外网的集成测试、生产代码 | 否 |
| `docs/` | 工程文档、术语表、规范、ADR、运维手册 | 发布到站点的内容、生成的 HTML | 否 |
| `.github/` | CI / 部署工作流、Issue / PR 模板、CODEOWNERS 与 Actions 更新配置 | 业务脚本、Secrets、生成物 | 否 |
| 根目录 | 项目 / 协作文档入口、公开元文件与手写首页 / 404 | 随机脚本、临时文件、生成物 | 白名单选择 |

依赖规则：

- `scripts/lib/articles.cjs` 只处理内容模型、解析与规范化，不负责写页面或操作 DOM；`sync.cjs` 负责编排与 HTML 渲染。
- `scripts/lib/markdown.cjs`、`html.cjs` 不得依赖其他脚本或网络。
- `scripts/lib/http.cjs` 只被抓取脚本与测试使用；`sync.cjs`、`build.cjs`、`site.js` 不得发起网络请求。
- `tests/site.test.cjs` 可以读取任意源文件、require 脚本模块、启动本地 `serve.cjs` 测试实例；不得依赖真实 GitHub 网络。
- 浏览器运行时代码不得依赖 `scripts/`、`docs/`、`templates/` 或任何外部域名。

### 3.1 根目录文件白名单

根目录是仓库的公共门面，**只允许**以下白名单文件与标准顶层目录（`.github/`、`assets/`、`docs/`、`pages/`、`scripts/`、`templates/`、`tests/`）；生成产物只存在于本地工作区或 `_site/`，已 gitignore：

| 根目录文件 | 类型 | 是否发布 | 修改时需要同步 |
| --- | --- | --- | --- |
| `index.html` | 手写首页源文件（仅 `sync:` 区间生成） | 是 | `scripts/lib/articles.cjs` 的 `SITE_UPDATED`、设计系统、相关测试 |
| `404.html` | 404 源页面（根绝对路径） | 是 | `docs/operations.md` 的 404 说明、测试 |
| `README.md` | 项目入口文档 | 否 | 命令、目录树、本文标准 |
| `CONTRIBUTING.md` | 贡献入口 | 否 | `docs/contributing.md`、`CODE_OF_CONDUCT.md`、PR / Issue 模板 |
| `CODE_OF_CONDUCT.md` | 协作行为准则 | 否 | `CONTRIBUTING.md`、`docs/README.md`、本文基线表 |
| `SECURITY.md` | 安全披露入口 | 否 | `docs/security.md`、Issue 表单 `config.yml` |
| `CHANGELOG.md` | 变更记录 | 否 | 每次面向访客 / 流程变更同步 `Unreleased` |
| `package.json` | 脚本入口与包元数据 | 否 | `README.md` 常用命令、`docs/operations.md`、测试 |
| `site.webmanifest`、`robots.txt`、`favicon.ico` | 站点公开元文件 / 图标 | 是 | `scripts/build.cjs` 的 `PUBLISH`、图标维护文档、测试 |
| `.nojekyll` | GitHub Pages 禁用 Jekyll 的标记 | 是 | `scripts/build.cjs` 的 `PUBLISH`、部署排查 |
| `.editorconfig`、`.gitattributes`、`.gitignore` | 仓库与文本 / 版本控制配置 | 否 | 本文标准、相关测试 |

新增、移动或删除根目录文件时，必须同步更新本表、`scripts/build.cjs` 的 `PUBLISH`（若公开）与 `tests/site.test.cjs`；属于公开 URL 或构建边界变化时先走 ADR 流程。

## 4. 命名规范

### 4.1 通用文件与目录

| 对象 | 规则 | 示例 |
| --- | --- | --- |
| 站点级资源目录 / 文件名 | 小写 kebab-case 或约定俗成的小写单词 | `assets/img/og-image.png`、`assets/fonts/InterVariable.woff2` |
| 根目录入口文档 | 遵循 GitHub / 社区惯例使用大写文件名 | `README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md` |
| Issue / PR 模板与平台配置 | `.github/` 下使用平台约定文件名；Issue 表单 YAML 用 snake_case | `.github/pull_request_template.md`、`.github/ISSUE_TEMPLATE/bug_report.yml` |
| 脚本文件 | 动词 / 领域短词，小写；Node 扩展名 `.cjs` | `scripts/sync.cjs`、`scripts/new.cjs` |
| 共享库 | `scripts/lib/<名词>.cjs`，只导出函数 / 常量 | `scripts/lib/articles.cjs` |
| 测试文件 | `*.test.cjs`；当前为单文件 `tests/site.test.cjs` | — |
| 模板 | `templates/<类型>.<ext>` | `templates/article.md` |
| 文档 | 小写 kebab-case `.md`；规范放 `standards/`，决策放 `decisions/` | `docs/design-system.md`、`docs/standards/documentation.md` |
| ADR | `docs/decisions/NNNN-<slug>.md`，四位递增编号 | `decisions/0002-light-dark-tokens.md` |
| 内容目录 | 目录名 = 前端 `title`，允许中文、空格、`&`、`：`；不得包含 `< > : " / \ \| ? *`，不得以点或空格结尾 | `pages/notes&writing/一套能撑住深浅色的设计变量/` |
| 内容源文件 | 文章固定 `正文.md`；探索固定 `page.html` | — |
| 页面级图片 | 放在 item 的 `img/`，小写 kebab-case，不带空格与中文 | `img/cover.svg` |
| 页面级样式 / 脚本 | 固定 `assets/page.css`、`assets/page.js` | — |

### 4.2 公共 URL 与标识符

- 公开 HTML 路径是兼容接口：`/`、`/404.html`、`/writing.html`、`/explore.html`、`/projects.html`、`/pages/<collection>/<encoded title>/`。
- 内容目录名即 URL 段；链接生成统一经 `scripts/lib/articles.cjs` 的 `urlSegment()` / `pageUrl()`，不要手拼编码。
- CSS 类名遵循设计系统：组件用 `.ui-*`，页面模式用 `.hero-*`、`.post-item__*`、`.project-item__*`、`.explore-item__*`、`.archive-*`、`.notfound-*`、`.prose` 等；不要新增无前缀的新体系。
- 数据属性遵循 `data-<模块>-<用途>` 或既有约定（如 `data-archive-item`、`data-archive-search`、`data-contrib-refresh`、`data-repo`）。
- DOM `id` 必须全页唯一；锚点由生成器生成时保持稳定。

## 5. 哪些是源文件，哪些是产物

| 路径 | 性质 | 提交 | 生成者 / 说明 |
| --- | --- | --- | --- |
| `index.html` | 混合源文件 | 是 | 手写主体；仅 `<!-- sync:... -->` 区间由 `sync` 维护 |
| `pages/**/正文.md`、`page.html`、`img/`、`assets/` | 内容源 | 是 | 人工编写；front matter 是元数据唯一来源 |
| `assets/**`（除 `data/*.json` 生成脚本产物外） | 站点源资源 | 是 | CSS / JS / 字体 / 图标 / 可提交快照 |
| `docs/**`、`tests/**`、`scripts/**`、`templates/**`、`.github/**` | 工程资料与协作配置 | 是 | 不发布，不进入 `_site/` |
| `README.md`、`CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md` | 项目与协作入口文档 | 是 | 不发布，平台展示与仓库评审使用 |
| `pages/**/index.html`、`writing.html`、`explore.html`、`projects.html` | 构建产物 | **否** | `npm run sync` / `npm run build` 生成 |
| `sitemap.xml`、`feed.xml` | 构建产物 | **否** | `sync` 生成 |
| `_site/` | 部署产物 | **否** | `build` 生成，Pages 上传 |
| `.tmp-art/`、`node_modules/`、`*.log`、`.env*` | 本地临时 / 环境 | **否** | `.gitignore` 排除 |

规则：

- **任何生成物都不要手改**；修改源文件后重新运行 `npm run sync` 或 `npm run build`。
- 新生成的公开文件若位于根目录，必须加入 `scripts/build.cjs` 的 `PUBLISH` 白名单；若位于 `pages/`，确认 `publishable()` 过滤不会误发源文件。
- 新增 `.gitignore` 规则前先确认不会误伤 `assets/data/*.json` 或 `pages/**/img/` 中的已提交资源。

## 6. 文件放置决策

新增文件时按以下顺序判断：

1. **是页面内容或页面私有资产吗？** → `pages/<collection>/<标题>/`，按内容契约命名。
2. **是访客运行时要加载的共享资源吗？** → `assets/`；页面专属就回到第 1 步。
3. **是构建 / 抓取 / 脚手架 / 本地预览逻辑吗？** → `scripts/`；可复用无副作用逻辑放 `scripts/lib/`。
4. **是自动化质量门吗？** → `tests/`。
5. **是内容骨架吗？** → `templates/`。
6. **是工程说明、规范或决策记录吗？**
   - 入口导航 / 领域说明 → `docs/<topic>.md`；
   - 跨文档统一术语 → `docs/glossary.md`；
   - 跨项目排布或写作标准 → `docs/standards/`；
   - 架构决策 → `docs/decisions/NNNN-<slug>.md` 并更新索引；
   - 面向用户的版本变化 → 根目录 `CHANGELOG.md` 的 `Unreleased`。
7. **是 CI / 协作模板吗？** → `.github/`：工作流放 `workflows/`，Issue 表单放 `ISSUE_TEMPLATE/`，评审归属放 `CODEOWNERS`，Actions 更新策略放 `dependabot.yml`。
8. **是公开站点元文件吗？** → 根目录，并更新 `PUBLISH` 与测试；否则不要放根目录。

## 7. 拆分与扩展准则

- **单文件 CSS / JS**：继续集中直到出现明确的独立发布或团队所有权边界；拆分时必须同步更新设计系统、`renderShell()` 引入、测试与缓存策略。
- **脚本**：新命令放 `scripts/<verb>.cjs`；两个以上脚本共用的纯逻辑提升到 `scripts/lib/<noun>.cjs`。CLI 参数解析留在入口脚本。
- **测试**：当前所有检查集中于 `tests/site.test.cjs`，便于共享 helper 与全量发现。若文件规模影响可读性，按领域拆分 `tests/*.test.cjs`，`node --test` 会自动发现；共享 helper 可放 `tests/helpers/`。
- **文档**：新增文档长度 > 200 行时提供目录；拆分为多个文档时保留原路径的索引或迁移说明，避免引用断裂；新增 / 重命名文档必须同步 `docs/README.md`、本文件目标树并让文档测试通过。
- **术语与变更记录**：新术语先确认是否已有定义，再写 `docs/glossary.md`；用户可见行为变化写入 `CHANGELOG.md` 的 `Unreleased`，发布时定版并开启新的空段。
- **内容集合**：新增集合需要改动 `articles.cjs` 的 `COLLECTIONS`、`sync.cjs` 的页面 / 归档 / 首页生成、`build.cjs` 白名单（若为根级归档）、测试与多处文档，属于架构变更，应先写 ADR。

## 8. 目录变更检查清单

重命名、移动或新增目录 / 根目录文件时，至少检查：

- [ ] `.gitignore` 与 `.gitattributes` 是否仍正确匹配；
- [ ] `scripts/build.cjs` 的 `PUBLISH` 与 `publishable()` 是否覆盖 / 排除正确文件；
- [ ] `scripts/sync.cjs`、`scripts/new.cjs`、`templates/` 中的路径是否更新；
- [ ] `tests/site.test.cjs` 与 `docs/` 中的路径 / 断言是否更新；
- [ ] `README.md`、`docs/README.md`、`docs/standards/` 与相关文档的目录树 / 文档地图是否同步；
- [ ] `.github/` 的工作流、Issue 模板、PR 模板、CODEOWNERS 与 Dependabot 配置是否仍指向真实路径与分支；
- [ ] `CHANGELOG.md` 与需要保留的索引 / 迁移说明是否更新；
- [ ] 旧路径若已公开，评估是否需要重定向或保持兼容别名。

## 9. 商用级仓库基线

以下基线将「可维护的专业仓库」转化为可检查的文件与外部设置。状态以当前仓库为准；新增项目或迁移仓库时按下表补齐。

| 基线项 | 仓库落点 | 要求 | 检查 / 状态 |
| --- | --- | --- | --- |
| 项目入口 | `README.md` | 定位、快速开始、命令、目录总览、技术栈、文档入口、部署与许可状态 | 自动化存在性检查；人工复核 |
| 开发与协作 | `CONTRIBUTING.md` + `CODE_OF_CONDUCT.md` + `docs/contributing.md` | 本地环境、工作流、提交规范、完成定义、评审与 ADR 流程；行为准则与报告渠道清晰；PR 模板与之一致 | 自动化存在性 + 文档检查 |
| 安全策略 | `SECURITY.md` + `docs/security.md` | 支持版本、私密披露路径、范围、威胁模型与安全评审清单 | 自动化存在性 + 文档检查 |
| 变更记录 | `CHANGELOG.md` | Keep a Changelog 结构，必须有 `Unreleased` 段；用户可见变化必须同步 | 自动化检查 |
| 文档体系 | `docs/README.md`、`docs/glossary.md`、`docs/standards/`、`docs/decisions/` | 所有正式文档带元信息并由文档地图覆盖；相对链接与标题锚点可解析、`npm run` 命令存在、长文档有目录；架构决策有 ADR；术语统一 | 自动化检查 |
| 协作模板 | `.github/pull_request_template.md`、`.github/ISSUE_TEMPLATE/` | PR 自检覆盖生成物 / 测试 / 文档 / 安全 / 手动检查；Issue 表单禁止公开披露安全细节 | 自动化存在性检查 |
| 评审所有权 | `.github/CODEOWNERS` | 默认维护者负责全仓评审；团队扩展后按目录细化 | 人工核对 GitHub 生效状态 |
| 依赖与 Actions 更新 | `.github/dependabot.yml` | 无 npm 依赖时仅配置 `github-actions` 月度更新并分组；PR 仍需评审与 CI | 配置检查 + 人工处理 PR |
| 持续集成与部署 | `.github/workflows/ci.yml`、`deploy.yml` | 最小权限、无 `npm install`、Node LTS 矩阵、build → test → `check:sync` 全部阻断发布、部署仅在 `main` / 定时 / 手动 | 自动化测试断言 + Actions 运行记录 |
| 编辑与文本规范 | `.editorconfig`、`.gitattributes` | UTF-8 无 BOM、LF 换行、2 空格缩进、去行尾空白（含 Markdown）；文本与二进制类型正确标记 | 自动化检查 + 人工复核 |
| 许可证与版权 | 根目录（当前未声明 `LICENSE`）+ `package.json` | 由权利人明确决定；未取得许可前 `package.json` 标记 `UNLICENSED`，README 声明保留所有权利，不得默认视为开源 | 自动化许可字段检查 + 需要权利人的书面决定；不自动添加 |
| 文档与运行资产边界 | `.gitignore`、`scripts/build.cjs`、`tests/site.test.cjs` | 生成物与工程资料不入库 / 不发布；仅白名单文件进入 `_site/` | 自动化测试 |
| 平台侧设置（不在 Git 中） | GitHub 仓库设置 | Pages Source = GitHub Actions；建议启用分支保护要求 CI 通过、开启 Private vulnerability reporting；确认 Actions 来自允许来源 | 仓库设置人工核对 |

维护规则：任何基线新增 / 删除都应先更新本表与 `tests/site.test.cjs`，涉及平台外部能力的变更（如许可证、分支保护）必须由维护者明确确认后再改，不通过脚本猜测或私有凭据操作。

## 10. 目录准入与反模式

### 10.1 新目录 / 新文件准入条件

新增顶层目录或跨模块文件前，必须同时满足：

1. **单一职责**：能用一句话说明它属于生命周期中的哪一段（内容源 / 站点资源 / 工程工具 / 质量门 / 文档治理 / 协作配置），且无法合理归入现有目录；
2. **明确边界**：写明是否发布、是否提交、由哪个脚本或流程生成 / 消费、谁负责维护；
3. **可验证**：添加或复用测试、构建白名单或文档检查来守护新边界；
4. **同步文档**：更新本规范第 2 节目标树、`docs/README.md`（如是文档）与相关专题文档，必要时新增 ADR。

### 10.2 常见反模式

| 反模式 | 后果 | 正确做法 |
| --- | --- | --- |
| 把构建 / 抓取脚本放在根目录 | 根目录公共入口被工具脚本淹没，`PUBLISH` 容易误发 | 放 `scripts/`；共享逻辑放 `scripts/lib/` |
| 把页面私有图片 / CSS / JS 放进 `assets/` | 全局资源目录混入一次性内容，删除条目后遗留死资源 | 放 `pages/<collection>/<标题>/img/` 或 `assets/page.*` |
| 把共享 token / 组件样式写进 `page.css` | 页面私有样式反向控制全站，设计系统分叉 | 共享样式进 `assets/css/style.css` 对应 `@layer`，页面只写自身布局 |
| 把文档、测试或设计稿放进发布白名单目录 | 开发资料被发布到公网或站点产物混入工程文件 | `docs/`、`tests/`、`templates/`、`.github/` 永不发布；公开文件走 `PUBLISH` 白名单 |
| 提交或手改生成物（`writing.html`、`pages/**/index.html`、`sitemap.xml` 等） | 与源内容漂移，CI 无法判断事实来源 | 只改源文件 / 脚本，运行 `npm run sync` 或 `npm run build` 现场生成 |
| 在根目录放任临时抓取物、日志或本地字体原文件 | 误提交风险、仓库噪声、体积膨胀 | 放 `.tmp-art/` 或系统临时目录，`.gitignore` 已排除 |
| 引入第三方运行时脚本 / 字体 / 统计 / 外链资源 | 破坏隐私边界、供应链与性能预算 | 本地资源 + 原生实现；确需引入时先写 ADR 并更新安全 / 质量文档 |
| 为一次性小改动拆分 `style.css` / `site.js` | 增加请求与缓存耦合，却没有清晰所有权 | 保持单文件直至出现明确独立发布 / 团队边界（见第 7 节） |

目录审查时与 `docs/standards/documentation.md` 的变更同步矩阵、`.github/pull_request_template.md` 自检项一起使用；任何偏离本规范的结构都需要在 PR 中说明理由，或先补 ADR。
