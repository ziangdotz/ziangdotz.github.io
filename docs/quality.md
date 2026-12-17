# 质量与检查

所有检查都在 `tests/site.test.cjs` 中，用 `node:test` 写成，零依赖。
本地运行 `npm run build && npm test`；CI 在 Node 20 / 22 矩阵上先 `npm run build` 再 `npm test`（生成页是构建产物，全新检出时不存在）。

## 按事故类型看检查

### 链接与路径失效

- 每页的本地 `href` / `src` 目标必须存在（相对路径按文件位置解析，根绝对路径按站点根解析）
- 同页锚点 `#id` 必须在当前页面存在；跨页锚点必须在目标页面存在
- `404.html` 只允许根绝对路径或外部链接——它会在任意深度的未知 URL 下渲染，相对路径必然失效
- CSS 中 `url()` 指向的文件必须存在
- `<use href="#icon-*">` 与 `<symbol>` 一一对应，没有未使用的 symbol

### 元信息漂移

- 可索引页面必须带齐 og / twitter / canonical；404 不索引
- 分享图真实存在，尺寸声明为 1200×630
- 结构化数据合法：首页 `Person`，文章 `BlogPosting`
- `sitemap.xml` 只列真实且可索引的页面，且所有可索引页面都在其中
- `feed.xml` 与每篇文章的 front matter 一致
- 探索页与 `page.html` 的 front matter 一致；首页探索手风琴条目与目录一一对应
- 首页贡献卡与 `assets/data/contributions.json` 一致（格子层级、日期窗口、统计与无障碍文本）
- `scripts/sync.cjs --check`：首页文章卡片、探索手风琴、项目卡片、贡献卡、sitemap、feed、页面元信息与元数据一致

### 布局与结构漂移

- 每页一个 `h1`、`id` 唯一、`lang="zh-CN"`
- 导航 `data-section` 与区块 `id` 对应，恰好一个 `aria-current="location"`
- 所有页面的 `<header>` / `<footer>` 归一化后逐字一致
- 页头品牌只保留 28px 的 Z 图标方块，不再有文字品牌名；链接的可访问名由 `aria-label` 提供
- 主题引导脚本各页逐字一致，且在样式表之前执行；`site.js` 带 `defer`
- Hero 只暴露一个 GitHub 入口（贡献卡底部），站内导航只由顶部 tabs 承担，避免同目的地链接重复播报
- Hero 左侧是纯标题面板，不含按钮：站点导航只由顶部 tabs 承担，避免首屏出现重复入口
- 中英两行共用 `.hero-line`：普通左对齐文本，前缀与名字之间只有一个自然空格（无额外 `margin` 或网格列），两行同字号、同字距、同基线；窄屏逐级降字号（≤400px `--fs-2xl`、≤330px `--fs-xl`）而不是裁切
- Hero 聚光层只有装饰作用：不含标题、`aria-hidden`、触屏与减少动效下隐藏，`h1` 始终唯一
- 聚光反色层覆盖整个 Hero（`z-index: 2`），贡献卡必须压在它之上（`z-index: 3`），保证胶囊滑到卡片下方时面板仍是焦点
- 聚光形状是 6 点拖尾 + 双半圆扫掠的 `polygon` 液态胶囊，不是固定圆；`requestAnimationFrame` 驱动，离场按最后位移方向缓出收缩
- 反色层必须重绘一份同框同行的反转纹理（`.hero-pattern--inverted`），胶囊内部不能是纯色填充
- 背景纹理必须是 MiMo 式的稀疏网格：字距 `.3em`、行距 `--lh-lede`、每段名字独立 `<b>` 且带 `.6em` 间隔，不能用 ` · ` 分隔符拼成一串
- 纹理上叠一层独立的 `.hero-veil` 元素（`position: absolute; inset: 0; z-index: 1; pointer-events: none`）做径向雾化：`radial-gradient(62% 50% at 32% 50%, color-mix(in srgb, var(--bg) 88%, transparent) 0%, color-mix(in srgb, var(--bg) 42%, transparent) 58%, transparent 100%)`；它必须与 `.hero-pattern` 并列而不是 `::after`，起点必须带透明度（禁止不透明起点），反色层内用 `var(--ink)`
- 文章封面必须是内联 SVG（`currentColor`、无硬编码颜色、`aria-hidden`），不得引用图片文件；图案由 slug 哈希决定，≤480px 改为满宽横幅
- 封面比例只能来自 `COVER_RATIOS`（`16:9` → `0 0 160 90`、`4:3` → `0 0 120 90`），`data-cover` 必须与 viewBox 和 CSS `aspect-ratio` 三者一致
- 文章列表是单列网格（`.post-list`），桌面端文案在左、封面在右（DOM 顺序仍是文案在前，保证可访问名以标题开头）；仅 ≤480px 用 `order: -1` 把封面提到视觉最上方
- 项目卡片必须来自 `assets/data/repos.json` 快照，一行对应一个仓库；只收录公开、非 fork 的仓库
- 探索区必须是横向手风琴：激活项 `flex: 4`、其余 `flex: 1`，只动画布局属性 `flex`（外加描边/底色与标题字号、字距过渡）；≤960px 转纵向堆叠
- 探索卡片必须自带 `<a>` 头部（`aria-expanded` + `aria-controls`）与 `role="region"` 正文，不得再拆出独立的预览面板
- 收起卡必须有装饰纹样（`.explore-item__art`，内联 SVG、`aria-hidden`）与展开箭头，展开时两者让位给正文
- 探索卡标题必须单行：`white-space: nowrap` + `overflow: hidden`，禁止 `-webkit-line-clamp` 多行截断；溢出时由内层 `.title-text` 横向滚动
- 项目卡仓库名必须与探索标题共用同一套机制（`.title-text` + `title-scroll`），禁止 `overflow-wrap: anywhere` 之类的中途断词
- 单行标题必须 `align-self: stretch`，否则收缩到内容宽度后溢出无法测量；滚动距离与时长的 CSS 变量必须由脚本测量写入，不得写死
- 悬停下划线必须加在内层 `.title-text`，加在裁剪的外层会被切断
- ≤960px 堆叠布局下探索区标题恢复 `white-space: normal` 换行，且必须关掉滚动动画
- `prefers-reduced-motion` 下标题滚动必须降级为 `overflow-x: auto` 手动滚动
- hover 展开必须用 `pointermove` 触发，禁止 `pointerenter`：展开会重排同排宽度，`pointerenter` 会在静止光标下被重排触发，造成连锁展开
- hover 只接受 `pointerType` 为 `mouse` / `pen` 且 `buttons === 0`；触屏拖动与手指滑动不得展开
- 已展开卡的头部必须是普通链接（不得 `preventDefault`），保证第二次点击能进入页面
- 项目行必须是左右两栏的卡片：左栏文字、右栏无边框无底色的开放式提交统计面板（`padding: 0`），两栏 `align-items: stretch` 保持等高
- 项目网格是两列，≤960px 塌成单列；卡片内的左右两栏只在 ≤480px 才改为上下堆叠
- 提交 sparkline 必须由快照的 `weekly` 周桶绘制：一条路径对应一个周桶、按仓库自身峰值缩放、0 提交时整块省略，不得画假数据
- 描述缺失时用真实事实拼一句（语言 / 许可 / 活跃度），不得写「暂无描述」这类填充文案
- 指针进入 Hero 时整块 `perspective(1200px) rotateX(-2.5deg)` 前倾，离开复位；`prefers-reduced-motion` 下不参与

### 样式系统分叉

- 调色板只用 `light-dark()`，不出现 `prefers-color-scheme: dark` 的第二套变量
- `@layer` 顺序固定，六个层各出现一次
- `@layer components` 内不得出现 `#hex` 或 `rgb()` 字面量
- 字号、行高不得绕过 token 阶梯（`0.88em` 仅用于行内代码相对字号）
- 颜色对比度契约：正文 ≥7:1、次要/元信息/accent ≥4.5:1、边框 1.3–1.6:1，浅色深色都算
- 字体 ≤80 KB，`unicode-range` 覆盖页面实际用到的拉丁字符
- 粗指针设备下有 ≥44px 触控目标规则
- `site.js` 是 IIFE，不输出 console

### 第三方与隐私

- 站点文件里不出现非白名单域名
- 运行时 `src`/`href` 不得指向第三方主机（`ziangdotz.github.io` 与 `github.com` 链接除外）

## 手动检查项

自动化覆盖不到、发版前值得过一眼的：

1. 深浅主题各看一遍首页与一篇文章，确认 `light-dark()` 在真实浏览器里生效
2. 键盘 Tab 走一遍：skip link → 导航 → 主题切换 → 正文链接，焦点环可见
3. 窄屏（≤400px）看导航横向滚动与页脚换行
4. 高对比度模式（Windows 强制颜色）下卡片与按钮边框仍在

## 浏览器基线

需要 2024 年之后的引擎（`color-scheme`、`light-dark()`、CSS `@layer`）。
更旧的浏览器退化为白底黑字，内容仍可读，只是失去主题切换与卡片层次。

## 失败时怎么办

| 失败 | 处理 |
| --- | --- |
| `generated content matches the article metadata` | 本地运行 `npm run build`（或 `npm run sync`）重新渲染后复测；CI 上先检查 build 步骤是否成功 |
| `homepage hero shows a GitHub contribution card ...` | 运行 `npm run contributions` 刷新 `assets/data/contributions.json`，再 `npm run build`；只提交快照，不提交生成的 HTML |
| `every public repository gets a project card` | 运行 `npm run repos` 刷新 `assets/data/repos.json`，再 `npm run build`；只提交快照 |
| `article front matter and feed agree` | 检查文章 front matter；`feed.xml` 由 build 生成，不要手改 |
| `color tokens meet the documented contrast contract` | 调整 token 颜色，不要放宽阈值；同步更新 `docs/design-system.md` 的数值表 |
| `cascade layers ...` / `component layer never hardcodes colors` | 把规则放回正确的 `@layer`，颜色改用 `var(--*)` |
| `404.html only uses root-absolute ...` | 把相对路径改为 `/` 开头 |
| `the font subset covers ...` | 按 `docs/operations.md` 重新生成字体子集 |
