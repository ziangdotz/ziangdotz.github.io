# ADR 0004：探索详情页独立布局与受信任 `page.html` 边界

- 状态：已采纳
- 日期：2026-12-24
- 相关文档：[架构](../architecture.md) · [内容维护指南](../content.md) · [设计系统](../design-system.md) · [安全与隐私](../security.md) · [质量策略](../quality.md)

## 背景

探索集合承载的是小实验、交互原型与独立页面，而不是统一格式的文章。早期所有页面都套同一套 `renderShell()` 共享壳（全站 header / footer、导航、sprite 与文章容器），带来两个问题：

- 探索页无法自由决定自己的整页结构与视觉风格；想做独立实验必须绕过生成器，导致卡片、归档、sitemap 与页面脱节；
- 共享壳包含全站导航与文章语义，与「独立实验页」的定位冲突，且增加不必要的 DOM 与样式约束。

同时，探索页允许作者直接编写 HTML 与页面级 CSS / JS，必须明确可信边界、可访问性底线与自动生成部分的职责，否则会与全站安全模型或元信息契约冲突。

## 决定

1. **一内容项一目录，探索源文件固定为 `page.html`**：目录名即 front matter 的 `title` 与 URL 段；`page.html` 顶部是 front matter，正文是完整的 `<body>` 级 HTML 片段，而非 Markdown。
2. **`renderShell({ layout: 'bare' })` 只生成共享 `<head>`**：包含标题、description、canonical、OG / Twitter、JSON-LD、首屏主题引导脚本、全站样式表与 `defer` 加载的 `site.js`；若页面存在 `assets/page.css` / `assets/page.js`，自动注入对应 `<link>` / `<script>`。
3. **`<body>` 完全归 `page.html` 所有**：生成器不注入全站 header / footer、导航、sprite、文章壳、页内 footer 或返回归档链接；模板提供 `<main id="content">`、唯一 `<h1>`、`.prose` 与 skip link 作为推荐起点，但允许替换为完全不同的布局。
4. **卡片入口统一经 `exploreHref(item)`**：默认在新标签页打开本目录生成的 `index.html`；front matter 配置 `link:` 时改开外链（仅接受绝对 `http(s)` URL），本地页面仍作为源内容备份生成。首页手风琴、探索归档卡片与底部入口使用同一目标与 `target="_blank" rel="noopener noreferrer"` + 视觉隐藏的新窗口提示。
5. **可信作者 HTML 边界**：`page.html` 是受 Git / PR 评审的受信任源文件，不得粘贴外部脚本、内联事件处理器或第三方资源；文章 Markdown 仍禁止原始 HTML。安全边界与评审清单详见 [`security.md`](../security.md)。
6. **共用质量门不豁免**：探索详情页仍须通过页面级检查——唯一 `<h1>`、唯一 `id`、本地链接与资源可解析、元信息与主题引导完整，且不含全站 header / footer。

## 后果

### 好处

- 探索页可以拥有完全独立的版式、交互与页面级样式脚本，不污染全站 CSS / JS；
- 探索条目仍由同一份 front matter 驱动首页卡片、归档页、sitemap 与 JSON-LD，派生内容不会脱节；
- 共享 `<head>` 统一了元信息、安全与主题行为，避免每个实验页重复实现；
- `assets/page.css` / `page.js` 按约定自动注入，页面目录自包含，删除条目不会遗留全站引用。

### 代价与风险

- 每个探索页需要自行维护语义结构、可访问性与响应式，模板不再是强制外壳；
- 生成器不能假设探索页存在全站导航或统一容器，测试必须按独立布局校验；
- 作者 HTML 是受信任代码，安全依赖 PR 评审；无法接纳不受信任的外部投稿直接进入构建。

### 缓解措施

- 测试保留页面级通用质量门，不要求探索页共享全站 header / footer；
- 模板提供推荐的可访问起点，`docs/content.md` 的检查清单与 `docs/quality.md` 的手动检查覆盖详情页；
- 外部跳转只能经 `link:` 配置并由生成器输出带保护的链接；外部脚本与内联事件处理器在评审与安全清单中明确禁止。

## 何时重新考虑

1. 探索页允许不受信任的外部作者投稿或接入 CMS / 在线编辑器时，需要引入 HTML 清洗、沙箱预览与隔离构建；
2. 多个探索页开始大面积重复同一套页头、导航或样式，出现明确的共享组件需求时，可增加可选 partial / 布局变体；
3. 探索页需要服务端能力（表单、鉴权、动态数据）时，已超出纯静态边界，应另立 ADR 评估托管方案。

## 参考

- [架构](../architecture.md) 的「内容到页面的构建链路」与「关键架构不变量」
- [内容维护指南](../content.md) 的「新增探索页」与「Front matter 契约」
- [设计系统](../design-system.md) 的「探索详情页独立布局」
- [安全与隐私](../security.md) 的「浏览器与 DOM 安全」
- [ADR 0001：没有打包器，只有零依赖生成脚本](0001-no-build.md)
