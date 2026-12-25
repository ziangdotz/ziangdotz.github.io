# 术语表

> 文档类型：Glossary · 读者：所有维护者 / 贡献者 / 内容作者 · 状态：生效中
>
> 事实来源：`scripts/lib/articles.cjs`、`scripts/sync.cjs`、`scripts/build.cjs`、`assets/css/style.css`、`tests/site.test.cjs`

本表统一仓库文档、代码注释与评审意见中的核心术语。术语在其他文档中首次出现时优先链接到本表，不重复定义多套含义。

## 内容与构建

| 术语 | 定义 | 事实来源 |
| --- | --- | --- |
| 内容集合（collection） | `pages/` 下的两类内容分组：文章 `notes` 位于 `pages/notes&writing/`，探索 `explore` 位于 `pages/explore&experiments/`。项目不设内容目录，来自仓库快照。 | `scripts/lib/articles.cjs` 的 `COLLECTIONS` |
| 内容项（item） | 内容集合下的一个目录；目录名即标题与 URL 段，目录内自带源文件、`img/`、可选 `assets/page.*` 与生成的 `index.html`。 | `scripts/lib/articles.cjs` |
| 源文件 | 作者编辑的事实来源：文章为 `正文.md`，探索页为 `page.html`；`index.html` 永远不是源文件。 | `docs/content.md` |
| front matter | 源文件顶部 `---` 包围的 `key: value` 元数据块；只支持单层键值，不解析嵌套 YAML，`#` 开头为注释。 | `parseFrontMatter()` |
| 生成页面 | 由 `sync` 写入的 `pages/**/index.html`；文章套共享壳，探索页只补 `<head>`。属于构建产物，不提交。 | `scripts/sync.cjs` |
| 构建产物 | 可由源文件重新生成的页面、归档页、`sitemap.xml`、`feed.xml` 与 `_site/`；全部 gitignore，不手改、不提交。 | `.gitignore`、`scripts/build.cjs` |
| 部署产物 | `npm run build` 收集到 `_site/` 的白名单文件集合，由部署工作流上传为 Pages artifact。 | `scripts/build.cjs` |
| 同步区间 | 首页 `index.html` 中由 `<!-- sync:name:start -->` / `<!-- sync:name:end -->` 包住的生成区域；只有区间内部由 `sync` 维护。 | `replaceRegion()` |
| `SITE_UPDATED` | 首页手写区域最近一次有意义修改的日期，影响 `sitemap.xml` 首页 `lastmod`；条目的日期来自各自 front matter。 | `scripts/lib/articles.cjs` |
| 快照 | 提交在 `assets/data/*.json` 的确定性 GitHub 公开数据：`contributions.json` 与 `repos.json`。浏览器只读同源快照；抓取失败保留旧快照。 | `scripts/contributions.cjs`、`scripts/repos.cjs` |
| 首页预览上限 | 首页只生成集合前 N 项：文章 4、项目 4、探索 5；只有总数超过上限时才生成「查看全部」链接。 | `scripts/sync.cjs` 的 `HOME_LIMITS` |
| 归档页 | 完整列表页 `/writing.html`、`/explore.html`、`/projects.html`，复用共享壳与渐进增强筛选。 | `scripts/sync.cjs` |
| facets | 归档筛选用的归一化标签集合：文章为 `category + tags`，探索为 `tag + tags`；去空白、不区分大小写去重并保持顺序。 | `normalizeFacets()` |
| 搜索索引 | 写入归档卡片 `data-search` 的小写、空白折叠文本，由目录名、摘要、分类 / 标签 / `tag` 与 `kicker` 组成。 | `normalizeSearch()` |
| 共享壳 | `renderShell()` 生成的页面 `<head>`、页头、页脚、导航、图标 sprite 与主题引导，供首页、404、文章详情页与归档页复用。 | `scripts/sync.cjs` |
| 独立布局（`bare`） | `renderShell({ layout: 'bare' })` 只输出共享 `<head>`；探索详情页的 `<body>` 完全来自 `page.html`，不含全站 header / footer。 | `scripts/sync.cjs` |
| 质量门 | 阻断合并或发布的自动化检查：`npm run build`、`npm test`、`npm run check:sync` 以及 `git diff --check` 本地检查。 | `tests/site.test.cjs`、`.github/workflows/` |

## 设计与交互

| 术语 | 定义 | 事实来源 |
| --- | --- | --- |
| 设计 token | `@layer tokens` 中定义的 CSS 自定义属性：颜色、字体、字号、行高、圆角、间距与布局变量；组件不得绕过 token 写颜色或字号字面量。 | `assets/css/style.css` |
| 级联层 | 固定的 `@layer tokens, base, components, pages, utilities, overrides` 顺序；优先级只由声明顺序决定。 | `docs/design-system.md` 的「级联层」 |
| 主题 | `<html>` 上的 `data-theme` 状态，值只能是 `light` / `dark` 或不存在（跟随系统）；颜色由单份 `light-dark()` 解析。 | `assets/js/site.js`、主题引导脚本 |
| 封面比例 | 文章 front matter `cover` 支持 `16:9` 与 `4:3`，映射到 `COVER_RATIOS` 的 SVG `viewBox` 与 CSS `aspect-ratio`。 | `scripts/lib/articles.cjs`、`docs/design-system.md` |
| 探索线条插画 | 收起态探索卡中的 `640×460` 宽幅画布内联 SVG `.explore-item__art`，`preserveAspectRatio="xMinYMid slice"` 只露出左侧一部分以保留原窄显示效果，与展开预览共用同一画布坐标；使用 `EXPLORE_MOTIFS` 两组（网站 / 桌面工具）细线母题，包含细线图标、胶囊按钮、卡片、图表与控件，统一按 8px 基准间距对齐；无展开箭头。 | `scripts/sync.cjs`、`docs/design-system.md` |
| 探索预览 | 展开态探索卡正文中的 `.explore-item__preview`（`data-explore-preview="mock"`）：`640×460` 内联 SVG，为收起态同一画布（`exploreMotif(item)`）按宽度补全右侧的完整版；未来替换真实截图时保留该容器与钩子。 | `scripts/sync.cjs`、`docs/design-system.md` |
| 新窗口提示 | 所有 `target="_blank"` 外链附带的 `.visually-hidden` 文本「（新窗口打开）」，并配合 `rel="noopener noreferrer"`。 | 链接生成器与测试 |
| 规范等级 | 文档中「必须 / 应该 / 可以」分别对应 MUST / SHOULD / MAY；必须项通常由测试或质量门强制。 | `docs/design-system.md`、`docs/standards/documentation.md` |
| ADR | Architecture Decision Record，架构决策记录；存放在 `docs/decisions/NNNN-<slug>.md`，记录背景、决定、后果与重新考虑条件。 | `docs/decisions/README.md` |
