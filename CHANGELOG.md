# 变更记录

本文件记录对站点访客、内容作者与维护者可见的重要变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

尚未发布的改动放在 `## [Unreleased]`；发布时改为 `## [x.y.z] - YYYY-MM-DD` 并新建空的 `Unreleased` 段。生成物（`pages/**/index.html`、三个归档页、`sitemap.xml`、`feed.xml`、`_site/`）不在此列出，它们由每次构建重建。

## [Unreleased]

### Added

- 探索条目支持在 `page.html` front matter 配置 `link:` 外链；首页探索卡片、探索归档卡片与底部入口均在新标签页打开，本地 `index.html` 仍生成作为源内容备份。
- 新增零依赖本地预览服务 `scripts/serve.cjs`，提供受同源与回环保护的 `POST /__refresh`，本地按钮可一次完成 `contributions → repos → sync → build`。
- 首页贡献拼格新增悬停 / 触屏日贡献 tooltip，增强后移除原生 `title` 避免双重提示。
- 探索归档封面复用首页 `EXPLORE_MOTIFS` 线条并统一 `vector-effect: non-scaling-stroke` 屏幕线宽。
- 文档体系新增文档中心、架构 / 内容 / 设计系统 / 质量 / 运维 / 安全 / 协作指南、仓库排布与文档写作标准、[术语表](docs/glossary.md) 与本变更记录。
- 仓库治理基线新增 `.github/CODEOWNERS`、Dependabot（仅 GitHub Actions）、Issue 表单、PR 模板与 `CODE_OF_CONDUCT.md` 行为准则。
- 新增 ADR [0004](docs/decisions/0004-explore-bare-layout.md)（探索详情页独立布局与受信任 `page.html` 边界）与 [0005](docs/decisions/0005-local-refresh-service.md)（本地预览刷新服务与静态快照部署边界）。
- 自动化测试新增文档链接、标题锚点、`npm run` 命令引用、单 H1 / 长文档目录、元信息、文档地图、许可字段与协作基线检查；CI 与部署流程新增 `npm run check:sync` 幂等校验。

### Changed

- 探索区块收敛为极简线条插画与展开态模拟页面预览：移除卡片内全部介绍文字、旧摘要 / 眉题 / 目录与收起态底部箭头，统一细线 `stroke-width: 0.9`。
- 探索详情页改为独立布局（`renderShell({ layout: 'bare' })`）：只保留共享 `<head>`，`<body>` 完全由 `page.html` 决定，不再注入全站 header / footer。
- 首页探索区按 MiMo 产品矩阵比例改为横向手风琴；文章、项目、探索卡片与归档页样式、响应式和可访问性同步更新。
- 探索收起卡线条插画收敛为网站与桌面工具两种母题（`EXPLORE_MOTIFS` 两组），统一在 `640×460` 宽幅画布上绘制：收起态用 `preserveAspectRatio="xMinYMid slice"` 只露出左侧一部分（保留原窄显示效果），展开预览按卡片宽度显示完整画面并补全右侧内容，不再重排组件导致错位，归档封面复用同一画布；同步细化网站与桌面工具两组母题（细线图标、CTA 按钮、功能卡片与图表、主视觉横幅；工具列、矢量选区手柄、浮层卡片与检查器面板），并按统一 8px 基准间距重新排布组件。
- 探索预览堆叠布局的宽高比写法统一为 `640 / 460`，与 SVG `viewBox` 完全一致；`.editorconfig` 对 Markdown 同样启用行尾空白修剪，与文档质量门保持一致；`package.json` 标记 `license: "UNLICENSED"` 与 README / ADR 的权利声明一致。
- 统一仓库排布规范：补充根目录文件白名单、目录准入条件与常见反模式，并同步商用级仓库基线表。

### Fixed

- 修复探索卡片 hover 展开后预览与收起态线条插画不是同一画面的问题：展开预览改为渲染 `exploreMotif(item)` 同一母题的完整版，并让母题按条目在完整探索列表中的固定位置选定，首页、展开态与归档页封面保持一致。
- 修复 GitHub Pages 项目区域数据停滞：部署工作流此前只在定时任务刷新快照，push / 手动部署直接使用已提交旧快照；现在每次部署（push `main` / 手动 / 每 6 小时定时）都会先刷新贡献与仓库快照再构建部署，项目卡最新提交、推送月份、sparkline 与贡献卡随部署更新；`repos.cjs` 在 Actions 中使用只读 `GITHUB_TOKEN` 提升 API 配额；线上刷新按钮提示同步更新为「每次部署与每 6 小时定时刷新」。
- 修复探索卡片底部入口在箭头图标后多出字面量 `>` 的问题。
- 修复文档写作规范中跨目录相对链接失效，以及部分文档对已移除箭头 / 旧路由的过期描述。

### Documentation

- 统一文档元信息、阅读路径、变更同步矩阵与发布 / 故障处理手册；补充数据快照字段契约、已知限制、文档锚点 / 命令 / 长文档目录质量门与仓库目录准入反模式。

## [1.0.0] - 2026-12-17

### Added

- 原生 HTML / CSS / JavaScript 个人主页与静态内容系统，无框架、无打包器、无运行时或开发 npm 依赖。
- 零依赖 Node 生成与构建链路：`scripts/sync.cjs` 渲染页面、首页区块、归档页、`sitemap.xml` 与 `feed.xml`，`scripts/build.cjs` 按白名单收集 `_site/`。
- 文章与探索页内容模型：`pages/` 一内容项一目录，front matter 驱动独立页面、卡片与归档，生成物 gitignore。
- 单份 `light-dark()` 调色板、级联层、token 阶梯、深浅主题、Hero 聚光、探索手风琴、单行标题滚动与归档筛选等完整设计系统。
- GitHub Actions CI（Node 20 / 22）与 Pages 部署流程，以及零依赖 `node:test` 质量门。
- 初始工程文档：架构、设计系统、内容、质量与运维文档。
