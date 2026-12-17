# 设计系统

## 级联层

`assets/css/style.css` 顶部声明一次顺序：

```css
@layer tokens, base, components, pages, utilities, overrides;
```

级联优先级只由这行声明决定，与各块在文件中的物理位置无关。文件里的物理顺序是 `tokens` → `base` → `utilities` → `components` → `pages` → `overrides`：基础工具类先写，组件与页面层再引用 token 和工具类。测试断言声明顺序、六个层各出现一次，并截取 `@layer components {` 到 `@layer pages {` 之间的切片，确认组件层不出现 `#hex` 或 `rgb()` 字面量。

| 层 | 内容 |
| --- | --- |
| `tokens` | `:root` 变量（颜色、阴影、字体、字号、行高、圆角、布局）与 `[data-theme]` 的 `color-scheme` 重定向 |
| `base` | 重置、排版默认值、`::selection`、`:focus-visible` 焦点环、`[hidden]`、`main:focus` |
| `components` | 按钮、图标按钮、文字链接、主题图标、卡片、圆点、徽标、标签、页头、导航 tabs、页脚；**不得写死颜色** |
| `pages` | Hero（纹理、雾化、聚光层、双语标题、贡献卡）、区块标题、项目、文章卡片、探索手风琴、文章页与正文、规格表、404 |
| `utilities` | `.ui-container`、`.mono`、`.ui-kicker`、`.ui-label`、`.ui-icon`、`.ui-icon--sm`、`.svg-sprite`、`.visually-hidden`、`.skip-link` |
| `overrides` | 响应式断点、粗指针触控目标、减少动效、强制颜色模式 |

## 调色板

每个颜色只写一次，写成 `light-dark(浅色, 深色)`：

| Token | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#ffffff` | `#0f0f0f` | 页面底色 |
| `--surface` | `#ffffff` | `#1b1b1b` | 卡片 |
| `--surface-2` | `#f6f6f3` | `#232322` | 次级填充、代码块、悬停、归档卡 |
| `--border` | `#d9d9d3` | `#35352f` | 常规描边 |
| `--border-strong` | `#b5b5ae` | `#56564e` | 悬停描边、激活探索卡描边 |
| `--ink` | `#101010` | `#f1f1ef` | 主文字、主按钮底色、反色层底色 |
| `--ink-2` | `#4d4d48` | `#b7b7b3` | 次要文字 |
| `--ink-3` | `#6a6a64` | `#94948f` | 元信息、纹理、装饰 |
| `--accent` | `#1f66bd` | `#6aa9f0` | 主色、焦点环、sparkline 折线 |
| `--accent-hover` | `#164e94` | `#96c3f6` | 悬停、强调徽标文字 |
| `--accent-contrast` | `#ffffff` | `#0f0f0f` | 主色上的文字 |
| `--accent-soft` | `#e9f1fb` | `#17283c` | 徽标浅底 |
| `--contrib-0` … `--contrib-4` | `#ebedf0` → `#216e39` | `#26262a` → `#39d353` | 贡献拼格五级（纯装饰，不参与文字对比度契约） |

### 其他 token

| 类别 | Token | 值 | 说明 |
| --- | --- | --- | --- |
| 阴影 | `--shadow-card` | 浅色两层 `transparent`；深色 `0 1px 0 rgb(255 255 255 / 0.04), 0 12px 32px -16px rgb(0 0 0 / 0.75)` | 浅色保持扁平，一条声明同时覆盖两种主题 |
| 字体 | `--font-sans` | `'Inter'`, 系统拉丁栈, `'Noto Sans SC'`, `'PingFang SC'`, `'Microsoft YaHei'` | 中文走系统字体 |
| 字体 | `--font-mono` | `ui-monospace`, `'SFMono-Regular'`, `'SF Mono'`, Menlo, Consolas, … | 编号、日期、统计数字 |
| 圆角 | `--radius-sm` / `--radius-md` | `4px` / `8px` | 控件与小封面 / 卡片、代码块、目录 |
| 布局 | `--container` | `1200px` | `.ui-container` 最大宽度 |
| 布局 | `--page-gutter` | `24px`（≤720px 为 `16px`） | 容器左右内边距 |
| 布局 | `--nav-height` | `52px`（≤720px 为 `40px`） | 页头高度、滚动偏移基准 |
| 布局 | `--scroll-offset` | `calc(var(--nav-height) + 20px)`；≤720px 为 `calc(var(--nav-height) + 44px + 20px)` | 锚点滚动留白 |
| 控件 | `--control-height` | `38px` | `.ui-button` 最小高度（粗指针 44px） |
| 行宽 | `--measure` | `34em` | 摘要、描述、列表导语的最大行宽 |

### 对比度契约

由 `tests/site.test.cjs` 中的「color tokens meet the documented contrast contract」自动校验，改色会立即报错：

| 组合 | 要求 | 当前值（浅 / 深） |
| --- | --- | --- |
| `--ink` / `--bg` | ≥ 7:1 | 19.03 / 16.95 |
| `--ink` / `--bg`、`--surface`、`--surface-2` | ≥ 4.5:1 | 最低 17.57 / 13.91 |
| `--ink-2` / `--bg`、`--surface`、`--surface-2` | ≥ 4.5:1 | 最低 7.85 / 7.82 |
| `--ink-3` / `--bg`、`--surface`、`--surface-2` | ≥ 4.5:1 | 最低 5.03 / 5.16 |
| `--accent` / `--bg` | ≥ 4.5:1 | 5.69 / 7.80 |
| `--accent-hover` / `--accent-soft` | ≥ 4.5:1 | 7.23 / 8.14 |
| `--border` / `--bg` | 1.3–1.6:1 | 1.42 / 1.55 |

## 字号、行高、行宽

字号阶梯（测试禁止绕过 `--fs-*` 的字面量，只允许行内代码的相对字号 `0.88em`）：

| Token | 值 | 用途 |
| --- | --- | --- |
| `--fs-2xs` / `--fs-xs` | 12px | 元信息、kicker、标签、徽标、月份 |
| `--fs-sm` | 13px | 辅助说明、按钮、导航、摘要、目录 |
| `--fs-base` | 15px | 中文正文、收起态探索标题 |
| `--fs-lg` | 17px | 导语、文章卡片标题、项目名、sparkline 总数 |
| `--fs-xl` | 20px | 贡献统计数字、≤330px 的 Hero 行 |
| `--fs-2xl` | 24px | 区块标题、正文 h2、展开态探索标题、≤400px 的 Hero 行 |
| `--fs-display` | `clamp(34px, 4.6vw, 56px)` | 首页 h1、404 h1 |

行高同样走 token（测试禁止字面量）：`--lh-tight` 1.2、`--lh-control` 1.3、`--lh-label` 1.4、`--lh-snug` 1.5、`--lh-lede` 1.65、`--lh-relaxed` 1.7、`--lh-base` 1.75。

行宽：文章与探索二级页面的正文与首页保持同一容器宽度（`.ui-container`，1200px）；首页卡片摘要（`.post-item__excerpt`）、探索摘要（`.explore-item__summary`）、项目描述（`.project-description`）与 404 说明用 `max-width: var(--measure)`（34em，约 34 个汉字）限制行长；区块右侧说明 `.section-note` 默认 `30em`，≤960px 放宽到 `34em`。

## 主题

`<html>` 上的 `data-theme` 只有两个可能值 `light` / `dark`，或者不存在（跟随系统）。
它只改写 `color-scheme`，颜色本身由 `light-dark()` 解析。

- 切换方式：点图标在浅色 ↔ 深色之间切换（一次点击直接到位）；Shift + 点击清除选择，回到跟随系统
- 写入 `localStorage['site-theme']`，只写 `'light'` 或 `'dark'`；跟随系统时删除该键（引导脚本额外容忍历史值 `'system'`）
- 内联脚本 `data-theme-bootstrap` 在首次绘制前执行，各页逐字一致（测试比对），同时把 `<meta name="theme-color">` 写成 `#ffffff` / `#0f0f0f`
- 按钮初始带 `hidden`，由 `site.js` 的 `applyTheme()` 显示，避免无 JS 时留下一个点不动的按钮；页头右侧仍预留位置（`.header-tools { min-width: 36px }`）避免布局跳动
- 图标显示的是**下一步能切到的主题**：默认只显示太阳；`:root[data-theme='light']` 隐藏太阳、显示月亮；跟随系统且系统为浅色时由 `@media (prefers-color-scheme: light) { :root:not([data-theme]) … }` 同样切到月亮
- 可访问名随当前主题更新：`aria-label` 为「当前深色主题，切换到浅色主题」或反向；`title` 在手动选择后追加「（Shift + 点击恢复跟随系统）」，跟随系统时为「（跟随系统）」；`data-mode` 记录 `light` / `dark` / `system`
- 系统主题变化时，仅在跟随系统（`explicit === null`）状态下重绘；手动选择后不受系统变化影响
- 关掉 JS 时 `color-scheme: light dark` 仍然跟随系统

## Hero 面板

Hero 左右各一块面板，等高（`.hero` 用 `align-items: stretch`，左栏 `.hero-copy` 是纵向 flex，聚光区 `flex: 1` 吃掉剩余高度）。左侧没有任何按钮：导航全部交给顶部 tabs。

`.hero` 是两列网格 `minmax(0, 1.3fr) minmax(320px, 0.7fr)`，`gap: clamp(16px, 2.4vw, 32px)`，下边距 `clamp(32px, 5vw, 56px)`；用 `margin-bottom` 而非 `padding`，让共享纹理止步于内容盒。`cursor: crosshair`、`transform-origin: 50%`、`transition: transform 300ms ease-out`。

`ziangdotz ·` 纹理是**整个 Hero 的共享背景** `.hero-pattern`（`position: absolute; inset: 0; z-index: 0`），从左侧文字后面一直铺到右侧贡献卡背后，10 行、奇偶行错位、`--ink-3` + `opacity: 0.16`、`pointer-events: none; user-select: none`。

纹理的疏密照 MiMo 的比例来，而不是按普通正文的密度：

| 参数 | MiMo（600px 高） | 本站（318px 高） |
| --- | --- | --- |
| 字号 | 52px（8.7%） | `clamp(18px, 2.6vw, 30px)`（9.4%）；≤960px 为 `clamp(24px, 5vw, 42px)`；≤480px 只收紧字距 |
| 字距 | `.3em` | `.3em`；≤480px 为 `.22em` |
| 单元间隔 | `margin-right: .6em` | `margin-right: .6em`（每段 `<b>ziangdotz</b>` 独立）；≤480px 为 `.45em` |
| 行距 | `1.6` | `--lh-lede`（1.65） |
| 奇偶行错位 | `-2em` | `-2em` |

关键是**每段名字是独立的 `<b>` 且带自己的间隔**，而不是用 ` · ` 分隔符拼成一整串——这样字距、间隔、行距三者叠加，背景才像稀疏的网格而不是密集噪点。纹理行宽会略微超出 Hero（约 5%），靠 `overflow: hidden` 裁切，这正是 MiMo 让图案“铺出画框”的手法。

反色层内另有一份同框同行的 `.hero-pattern.hero-pattern--inverted`：颜色换成 `var(--bg)`、`opacity: 0.2`，让胶囊内部读作「同一块背景反过来」。

### 径向雾化

MiMo 的 `.heroBackground:after` 在纹理上叠了一层径向渐变，中心用页面底色把纹理冲淡，让文字区域干净，图案只在边缘显露。本站把它做成与 `.hero-pattern` 并列的独立元素 `.hero-veil`（而不是纹理的 `::after`，这样纹理自身的 `opacity` 不会稀释雾化）：

```css
.hero-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: radial-gradient(
    62% 50% at 32% 50%, /* 中心对准左对齐的标题 */
    color-mix(in srgb, var(--bg) 88%, transparent) 0%,
    color-mix(in srgb, var(--bg) 42%, transparent) 58%,
    transparent 100%
  );
}
```

- 中心偏移到 `32% 50%`：标题左对齐，不像 MiMo 居中，雾化必须跟着文字走
- 起点是 88% 透明度的页面底色而不是不透明实色，核心区纹理仍保留约 12%，不是死白
- 反色层里的雾化改用 `var(--ink)`（`.hero-spotlight__layer .hero-veil`），胶囊滑过时是「深色雾化」而不是页面底色
- 纹理、雾化、文案都是装饰性层，带 `aria-hidden="true"`；HTML 中两者与 `.hero-spotlight__layer` 里的同名元素各出现一次，测试逐项校验

层级从下到上：`.hero-pattern`（0）→ `.hero-veil`（1）与 `.hero-copy`（1）→ `.hero-spotlight__layer`（2）→ `.hero-aside`（3）。层内顺序：`.hero-pattern`（0）→ `.hero-veil`（1）→ `.hero-spotlight__inner`（2），英文行 `.hero-spotlight__text`（1）压在纹理上。

左侧 `.hero-spotlight` 只是文字区（无边框、无底色、无圆角），内含 `h1`（中文行，唯一标题）。反色层不属于左栏：它是 Hero 的直接子元素 `.hero-spotlight__layer`（`aria-hidden`，`inset: 0`），覆盖整个 Hero，只含英文行。

### 中英对齐

两行都是普通左对齐文本，共用 `.hero-line`：`letter-spacing: 0`、`text-align: left`、同一 `--fs-display` 与 `--lh-tight`、`white-space: nowrap`。前缀（「你好，我是」/「Hello, I'm」）与名字之间只有一个自然空格，没有额外 `margin` 或网格列，所以两种语言的行距、字距、字号完全一致，只有左边缘固定不动。中文行末尾的句点是 `.accent`（`var(--accent)`）；反色层内 `.accent` 继承文字色，因为主色在反色底上过不了 4.5:1。

反色层内部用 `.hero-spotlight__inner` 复刻 Hero 的网格（`minmax(0, 1.3fr) minmax(320px, 0.7fr)`），英文行放在第一列，因此它精确落在中文行上；≤960px 时两边同时塌成单列，并补一行 `grid-template-rows: minmax(220px, auto) 1fr` 让英文行留在文字区那一行（`.hero-spotlight__text { grid-row: 1 }`、`.hero-spotlight { min-height: 220px }`）。

窄屏收紧：≤480px 只缩纹理字号、字距与间隔，≤400px 行字号降到 `--fs-2xl`，≤330px 降到 `--fs-xl`，保证 `ziangdotz.` 始终单行不裁切。

### 面板外观

左侧没有边框、没有底色、没有圆角，只是页面背景上的一段文字。整块 Hero 的纹理用 `--ink-3` + `opacity: 0.16`，浅色与深色下都只有约 1.2:1 的对比度（远低于 3:1 的「可见装饰」阈值），确保它退到标题后面；标题对纹理仍有 ≥14:1，不受干扰。

右侧贡献卡是不透明的 `.ui-card.hero-aside`（`--surface`、`--border`、`--radius-md`、`--shadow-card`、`padding: 20px`），并且 `z-index: 3` 压在反色层之上：胶囊即使扩张到覆盖整个 Hero，卡片仍是视觉焦点，文字不会被反色层盖住。卡片头部 `.ui-card__head` 追加底部分隔线（`padding-bottom: 12px; margin-bottom: 16px; border-bottom: 1px solid var(--border)`），标题前有一个 `--accent` 色圆点（`.ui-dot--accent`），右侧是 `updated YYYY.MM.DD` 的等宽注记（`.ui-card__note`，`lang="en"`）。

### 聚光揭示（液态胶囊 + 透视）

实现参照 MiMo 官网首页：不是固定圆，而是**跟随指针的液态胶囊**，整块 Hero 同时带轻微透视倾斜。

- 反转纹理：反色层里重绘一份与 `.hero-pattern` 同框、同行的纹理（`.hero-pattern--inverted`，颜色换成 `--bg`、透明度 0.2），所以胶囊内部看起来是**同一块背景被反过来**，而不是纯色填充；纹理 `z-index: 0`，英文行 `z-index: 1` 压在它上面
- 拖尾：6 个点逐帧向指针缓动，缓动系数 `0.7 - 0.04 * i`，越靠后越慢，形成液滴拖尾
- 胶囊成形：取首点 `head` 与末点 `tail`，以 `atan2(head - tail)` 为轴，在两点各扫一个半圆（每个 48 段、共 98 个顶点、半径随 Hero 高度取 `height * 0.34`，钳制 72–170px），拼成 `polygon(...)` 写入 `clip-path`
- 帧循环：`requestAnimationFrame` 驱动，静止且指针在内部时也持续渲染，保证拖尾收敛；指针进入时把 6 个点重置到落点，首帧是一个圆点而不是一道拖痕
- 离场：按指针最后两帧的位移方向滑出（位移 ≤2px 时退回径向），460ms cubic ease-out（`1 - (1 - p) ** 3`），尺寸按 `sqrt(1 - eased)` 单调收缩，滑行距离 `radius * 1.1 + 60`；另有 `EXIT_MS + 120` 的定时器兜底，避免 rAF 被限流时留下残影；离开时移除 `data-spotlight-active`，透视复位
- 透视：`.hero[data-spotlight-active] { transform: perspective(1200px) rotateX(-2.5deg) }`，`transform-origin: 50%` + `transition: transform 300ms ease-out`
- 焦点归属：反色层 `z-index: 2`，贡献卡 `z-index: 3`。胶囊滑到卡片下方时卡片仍压在层上
- 反色：层背景 `var(--ink)`、文字 `var(--bg)`，主题切换自动反转；实测对比度浅色 19.03:1 / 深色 16.95:1
- 降级：CSS 在 `(hover: none)`、`(pointer: coarse)`、`(prefers-reduced-motion: reduce)`、`(forced-colors: active)` 下隐藏整层并把 `.hero` 光标还原为 `auto`；`site.js` 在 `(hover: hover) and (pointer: fine)` 不满足或 `prefers-reduced-motion: reduce` 时提前返回，并监听 `fine` 的 `change`，混合设备切成粗指针时立即 `finishExit()` 收起；无 JS 时层保持 `clip-path: circle(0px at -300px -300px)`，完全不可见
- 可访问性：层内没有标题、不可聚焦、`aria-hidden`，页面可访问名仍是中文 h1；英文行单独标 `lang="en"`

## 文章卡片封面

首页每张文章卡片右侧有一块封面（`.post-item__cover`），由 `scripts/sync.cjs` 的 `renderCover()` 生成：

- **内联 SVG，不是图片文件**：不引用图片文件、没有额外请求、不会 404
- **比例由文章的 `cover` 字段声明**，只支持两种规格：

  | `cover` | SVG viewBox | 桌面形态 | CSS |
  | --- | --- | --- | --- |
  | `16:9`（默认） | `0 0 160 90` | 高度撑满文案栏（上限 148px），宽度由比例反推 | `aspect-ratio: 16 / 9` |
  | `4:3` | `0 0 120 90` | 同上，更窄更高 | `aspect-ratio: 4 / 3` |

  viewBox 与 `aspect-ratio` 来自 `scripts/lib/articles.cjs` 的同一张 `COVER_RATIOS` 表，母题按传入的宽高绘制，所以图形永远不会被拉伸。
- **图案由 slug 决定**：`headingId(slug)` 的哈希决定 4 种母题之一（同心圆 / 斜线 / 点阵 / 柱状），同篇文章永远同一图案，不同文章大概率不同
- **颜色走 token**：SVG 全部用 `currentColor`，容器 `color: var(--ink)`、底色 `var(--surface-2)`，深浅主题自动适配；实测图案（0.6 透明度）对底色 浅色 4.86:1 / 深色 5.32:1，过 4.5:1 门槛
- **纯装饰**：`aria-hidden="true"`，链接的可访问名仍是标题
- **布局**：`.post-list` 是单列 `display: grid; gap: 12px`，一行一篇文章。`.post-item__link` 是 `grid-template-columns: minmax(0, 1fr) auto; align-items: stretch; gap: 20px; padding: 22px 24px`——**桌面端文案在左、封面在右**。DOM 顺序是文案（`.post-item__body`）在前、封面在后，所以链接的可访问名以标题开头
- **封面尺寸**：`height: 100%; width: auto; max-height: 148px; align-self: center; justify-self: end;`——高度跟随文案栏、宽度由比例反推，上限 148px 防止高卡片把封面拉得过大；边框 `1px solid var(--border)`、`--radius-sm`、`--surface-2` 底、`--ink` 前景、`overflow: hidden`。悬停时卡片底色变 `--surface-2`、描边变 `--border-strong`，封面描边同步加深
- **≤720px**：只收紧 `padding: 18px 20px` 与 `gap: 14px`，仍保持左右布局
- **≤480px**：`.post-item__link` 改为单列 `minmax(0, 1fr)`、`gap: 12px`；封面用 `order: -1` 提到视觉最上方成为横幅（`width: 100%; height: auto; max-height: none; justify-self: stretch; align-self: auto`），并重新声明 `16/9` 与 `4/3` 两种 `aspect-ratio` 保持各自形状

`cover` 缺省为 `16:9`；写了不支持的比值时 `sync` 会直接报错，避免生成一个比例和 viewBox 对不上的封面。

## 探索区块

探索区是一排**横向手风琴**，参照 MiMo 产品矩阵：卡片共用一行，激活的那张长到 `flex: 4`，其余收成 `flex: 1` 的窄栏。

- 结构：`.explore-accordion`（`display: flex; gap: 10px`，固定 `height: 480px`）内每张 `.explore-item` 同时承载「头部」「纹样」「正文」——头部是 `<a>`（真链接），正文是 `role="region"`，不再有独立的预览面板
- 卡片外观：`--surface`、`1px solid var(--border)`、`--radius-md`、`--shadow-card`、`padding: 20px`、`overflow: hidden`、`cursor: pointer`；过渡 `flex 500ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms, background-color 160ms`
- 收起态：`padding-inline: 12px; align-items: center`，顶部是标签（`.explore-item__tag`）与**强制单行**的标题，中间是一张竖版装饰纹样（`.explore-item__art`，内联 SVG，母题由位置轮换决定，`--ink-3`、`opacity: 0.5`、`margin-top: 14px`、`flex: 1 1 0`），底部是 `28px` 高的展开箭头（`.explore-item__cue`，`margin-top: 12px`）；正文 `.explore-item__body` 为 `flex: 0 1 0; opacity: 0; visibility: hidden`，收起卡 hover 时底色变 `--surface-2`
- 标题的单行滚动机制见下方「单行标题」一节，与项目区共用；收起态标题 `--fs-base`、`--lh-snug`
- 展开态：`.is-active` 为 `flex: 4 1 0`、描边 `--border-strong`；标签变 `--accent-hover`；标题放大到 `--fs-2xl` 且 `letter-spacing: -0.02em`；纹样 `flex-grow: 0; margin-top: 0; opacity: 0` 把空间让给正文；正文 `flex-grow: 1; margin-top: 16px; opacity: 1; visibility: visible` 淡入（`opacity 220ms ease 240ms`，等宽度过渡过半才出现）；箭头 `height: 0; margin-top: 0; opacity: 0; overflow: hidden`
- 正文内部：`display: flex; flex-direction: column; gap: 10px`，依次是等宽大写眉题 `.explore-item__kicker`、`--fs-sm` 摘要 `.explore-item__summary`（`max-width: var(--measure)`）、可选目录 `.explore-item__outline`（`--ink-3`）、底部 `.explore-item__foot`（`margin-top: auto; padding-top: 12px`，左侧月份 `.explore-item__meta`、右侧 `.ui-text-link.explore-item__open`「进入探索页面」）
- 过渡：只动画 `flex` / `flex-grow` / `font-size` / `letter-spacing` / `margin-top` / `opacity`，`500ms cubic-bezier(0.23, 1, 0.32, 1)`，与 MiMo 一致；不动 `width`，避免每帧重排
- 交互（与 MiMo 产品矩阵一致）：
  - **hover 展开**：鼠标（或手写笔悬停）移入收起卡即展开；移出**不折叠**，最后碰过的那张保持展开——MiMo 也没有 `onMouseLeave`
  - **用 `pointermove` 而非 `pointerenter` 触发**：展开会让同排卡片重新分配宽度，布局在静止光标下移动，Chromium 会对滑到光标下的另一张卡补发 `pointerenter`，形成连锁展开、最终停在错的卡上；`pointermove` 只在真实移动时触发，重排不会引发它
  - `pointerType` 只接受 `mouse` / `pen`，`buttons !== 0` 时跳过（手指拖动滚动不会误展开）
  - **键盘**：`focus` 且 `:focus-visible` 时展开，作为 hover 的等价物；方向键（←/→/↑/↓ 循环）/ Home / End 在头部间移动并聚焦，`Escape` 收起整排；Enter 激活链接，`detail === 0` 的点击直接放行
  - **点击**：收起卡点开（头部或整卡非链接区域任意位置）；**已展开的卡头部是普通链接，再次点击进入页面**——触屏因此是「第一次点开、第二次进入」的两步模式；带修饰键（Meta/Ctrl/Shift/Alt）的点击不拦截
  - 正文里的「进入探索页面」始终可点；无 JS 时头部直接导航
- 可访问性：用 **disclosure** 而非 tab 模式——头部 `aria-expanded` + `aria-controls`，正文 `role="region"` + `aria-labelledby`；不做 roving `tabIndex`，因为六个面板是并列的独立内容，不是互斥视图。卡片 `overflow: hidden` 会裁掉外描边，所以头部 `:focus-visible` 用 `outline-offset: -2px`，并用 `.explore-item:has(.explore-item__head:focus-visible) { border-color: var(--accent) }` 把整张卡的描边也标出来
- 响应式：≤960px 改为纵向堆叠（`flex-direction: column`，`height: auto`），卡片等宽（`.explore-item, .explore-item.is-active { flex: 1 1 auto }`），纹样与箭头隐藏；此时卡片没有固定高度，正文改用 `flex: 0 0 auto` 按内容撑开（否则 `flex-basis: 0` 会把正文压成 0），且只有激活卡 `display: flex`，收起卡正文直接不占位；收起卡 `align-items: stretch; padding-inline: 20px`，标题恢复为完整换行

## 项目区块

项目区块不再手写，而是按 GitHub 公开仓库生成：

- 数据来自 `assets/data/repos.json`（`npm run repos` 抓取 `api.github.com/users/ziangdotz/repos`）
- 只收录**公开、非 fork** 的仓库；归档仓库保留但排在最后，并标注「已归档」
- 每行是一条**左右两栏**的卡片，两列网格依次排列所有仓库；一行只有一个链接，整行可点
- 卡片外观：`.project-item` 为 `--surface`、`1px solid var(--border)`、`--radius-md`、`--shadow-card`，悬停底色 `--surface-2`、描边 `--border-strong`；`.project-item__link` 是 `grid-template-columns: minmax(0, 1fr) clamp(200px, 42%, 260px); align-items: stretch; gap: 14px 20px; height: 100%; padding: 16px 18px`
- 左栏（`.project-item__body`，`display: flex; flex-direction: column; gap: 6px`）：
  1. 头部 `.project-item__head`：`PROJECT / 001`（等宽、`--ink-3`、`lang="en"`）+ 状态徽标（`.ui-badge`，活跃项为 `.ui-badge--accent` 带 `--accent` 圆点；归档项为普通徽标带 `--ink-3` 圆点），有 star 时再加一个 `★ N` 徽标
  2. 仓库名 `.project-item__title`（`--fs-lg` 17px、600、`letter-spacing: -0.01em`、**强制单行**，溢出时横向滚动，与探索区共用同一套 `.title-text` 机制）；悬停时标题变 `--accent-hover`，下划线画在内层 `.project-item__title-text` 上
  3. 一句描述 `.project-description`（优先 GitHub description，缺失时用语言/许可/活跃度拼一句真实事实；`--ink-2`、`--fs-sm`、`--lh-relaxed`、`max-width: var(--measure)`）
  4. 语言/许可/topics 标签 `.ui-chips`（`margin-top: auto; padding-top: 4px` 压到栏底，`aria-hidden="true"`，信息已在正文中）
- 右栏（`.project-item__panel`，`clamp(200px, 42%, 260px)`）：一块**无边框、无底色、`padding: 0`** 的开放式统计块（`display: flex; flex-direction: column; justify-content: space-between; gap: 6px`），读作卡片的一部分而不是嵌套盒子
  1. 头部 `.project-item__panel-head`：「提交活跃度」`.project-item__label`（`--ink-3`、`--fs-2xs`、字距 `.06em`）+ 右侧推送月份 `.project-item__pushed`（等宽、`lang="en"`）
  2. 中部：26 周提交 sparkline（`220×44` SVG：`--border` 基线 + `--accent` 14% 透明度面积 + `--accent` 折线 + 末点圆点；悬停时折线与圆点变 `--accent-hover`）
  3. 底部：`.project-item__panel-foot` 大号总数 `N`（`.project-spark__stat`，`--fs-lg` 600）+ 「次提交 / 26 周」（`.project-spark__unit`，`--ink-3`）；总数为 0 或拿不到数据时整块省略，改显示 `.project-item__panel-empty`「暂无提交记录」
- 两栏 `align-items: stretch`，面板高度始终等于文案栏
- **提交波动图**：`renderSparkline()` 用 `stats/participation` 的 26 个周桶画 220×44 的 SVG，按仓库自身峰值缩放（非零周至少留 10% 高度，单次提交也可见）；总数为 0 或拿不到数据时整块省略，不画假平线
- 状态徽标由推送时间推导：归档仓库显示「已归档」，否则近 6 个月内有推送显示「持续迭代」，再否则「暂停维护」
- **归档态**：`.project-item--archived` 底色用 `--surface-2`、标题 `--ink-2`、sparkline 的折线/圆点/面积改用 `--ink-3`；卡片仍可点击，只是视觉上读作冻结，而不是禁用
- 布局：`.project-grid` 是两列 `repeat(2, minmax(0, 1fr))`，`gap: 12px`；≤960px 塌成单列（卡片变宽，左右布局仍成立）；≤720px 内边距收紧到 `padding: 14px 16px`；≤480px 卡片内两栏改为单列 `minmax(0, 1fr)`、`gap: 12px` 上下堆叠
- 快照只保留卡片用到的字段（name / description / language / topics / stars / license / pushed / weekly / url），上游改结构时在抓取脚本里报错，而不是让页面悄悄变空

## 单行标题

探索区的卡片标题和项目区的仓库名共用同一套机制：**永远一行，放不下就横向缓慢往返滚动**，不换行、不省略号。

- 结构：外层 `.explore-item__title` / `.project-item__title` 负责裁剪，内层 `.title-text` 负责移动
- 外层：`display: block; width: 100%; min-width: 0; white-space: nowrap; overflow: hidden; align-self: stretch`
- 内层：`display: inline-block; white-space: nowrap`
- 溢出时脚本写 `[data-overflow]`（空属性），触发 `title-scroll` 关键帧（`ease-in-out infinite alternate`）；距离与时长写入 `--scroll-distance` / `--scroll-duration`，速度固定 `26px/s`，最短时长 `3.2s`
- 首尾各留 12% 的停顿（`0%, 12%` 在起点，`88%, 100%` 在终点），让人看清开头和结尾
- **`align-self: stretch` 是必需的**：两处外层都在 flex 列里，不拉伸就会被收缩到内容宽度，`scrollWidth === clientWidth`，溢出永远测不出来；收起态探索头也显式 `align-self: stretch`
- 重测时机：初始化、`document.fonts.ready`（字体替换会改变含英文的名称宽度）、`ResizeObserver` 监听容器与每个标题并做 560ms 防抖（不支持时退回 `resize` 事件）；探索区在头部获得焦点和指针移动时额外调度重测，因为展开一张卡会改变所有栏宽
- `clientWidth === 0`（过渡中或隐藏）或溢出距离 `≤1px` 时移除 `[data-overflow]`，交给静态排版
- 离屏时 `data-offscreen` 暂停动画（`IntersectionObserver` 监听 `.explore-accordion` / `.project-grid`，`animation-play-state: paused`），避免看不见的地方空转
- `prefers-reduced-motion` 下动画被全局禁用，改为 `overflow-x: auto` + 隐藏滚动条，可手动横向拖动
- 悬停下划线必须加在**内层** `.title-text` 上：外层裁剪，加在外层的装饰线会在两端被切断
- ≤960px 堆叠布局下探索区标题恢复 `white-space: normal` 换行并关闭滚动（`.explore-item__title-text { white-space: normal; animation: none !important; transform: none !important }`），因为栏宽足够，长标题该换行

## 状态与交互

- **悬停**：`.post-item`、`.project-item`、`.explore-item` 描边从 `--border` 变 `--border-strong`；文章卡与项目卡底色从 `--surface` 变 `--surface-2`，探索卡仅未激活项（`:not(.is-active):hover`）变底色，文章卡封面描边同步加深；`.ui-card` 是静态面板，没有 hover 规则；`.ui-text-link`、`.article-toc a`、`.article-footer a` 悬停变 `--accent-hover` 并出现下划线，项目卡标题悬停变 `--accent-hover`、下划线加在内层 `.title-text`；`.back-to-top` 悬停变 `--ink` 并出现下划线；`.prose a` 下划线常驻，悬停只把颜色改为 `--accent-hover`；`.ui-icon-button` 悬停加 `--border` 描边、`--surface-2` 底与 `--ink` 字；按钮底色 `--surface-2`、描边 `--border-strong`；主按钮悬停改 `--accent-hover` 底与 `--accent-contrast` 字
- **焦点**：`base` 层对 `:where(a, button, input, select, textarea, summary):focus-visible` 统一给 `outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--radius-sm)`；`main:focus { outline: none }` 是因为 `main` 带 `tabindex="-1"` 只作 skip link 落点；探索卡头部因父级裁剪改为 `outline-offset: -2px` 并给整卡 accent 描边；`.skip-link:focus` 从 `top: -80px` 滑入
- **导航当前态**：首页四个 tab 用 `data-section` 对应区块 id（`overview` → `writing` → `projects` → `explore`），同一时刻恰好一个带 `aria-current="location"` 与 `.is-active`，下划线由 `.ui-tabs a.is-active::after` / `.ui-tabs a[aria-current]::after` 画在 tab 底部 2px 的 `--accent`；内容页由生成器在 `writing` / `projects` / `explore` 上输出 `aria-current="location"`（无 `data-section`，不参与 scrollspy）
- **Scroll spy**（`initScrollSpy`）：不用 `IntersectionObserver`，而是按位置计算——阅读线为 `header 高度 + 24px`，取最后一个顶边越过阅读线的区块；滚到底部时强制激活最后一个区块，保证末段 tab 一定能高亮；点击 tab 或 `hashchange` 后先立即置为当前，并在 900ms 内忽略滚动更新，让平滑滚动不被中途的其他区块抢走高亮；用 `requestAnimationFrame` 合并同一帧内的多次 `scroll`/`resize`
- **年份**：`[data-current-year]` 由 `site.js` 在 `DOMContentLoaded` 时写成当前年份；HTML 里预写 `2026` 作为无 JS 时的值
- **归档 / 暂停维护**：不写 `disabled`，链接保持可点；归档只换底色、标题与 sparkline 颜色，状态徽标用中性样式；活跃项用 `--accent-soft` 底 + `--accent-hover` 字
- **图标**：页内所有图标来自每页内联的 `<svg class="svg-sprite">`（`aria-hidden`、零尺寸）里的 `<symbol>`，用 `<use href="#icon-*">` 引用；`.ui-icon` 默认 16px、描边 `currentColor`、`stroke-width: 1.7`、圆角端点；`.ui-icon--sm` 13px；纯装饰的图标带 `aria-hidden="true"`，新窗口外链在链接内追加 `.visually-hidden` 的「（新窗口打开）」

## 响应式断点

所有媒体查询都在 `@layer overrides`，按源文件出现顺序：

| 查询 | 主要变化 |
| --- | --- |
| `(max-width: 960px)` | Hero 与 `.hero-spotlight__inner` 塌成单列（层内补 `grid-template-rows: minmax(220px, auto) 1fr`，英文行 `grid-row: 1`，`.hero-spotlight` `min-height: 220px`）；探索手风琴纵向堆叠（`height: auto`、卡片 `flex: 1 1 auto`、收起卡 `align-items: stretch; padding-inline: 20px`、标题恢复换行并关闭滚动动画、纹样与箭头 `display: none`、正文 `flex: 0 0 auto; display: none`，仅激活卡 `display: flex`）；`.section-note` 放宽到 `34em`；项目网格单列；纹理字号 `clamp(24px, 5vw, 42px)` |
| `(max-width: 720px)` | `--page-gutter: 16px`、`--nav-height: 40px`、`--scroll-offset: calc(var(--nav-height) + 44px + 20px)`；页头高度 auto、`.header-inner` 允许换行；导航 `order: 3; width: 100%; height: 44px; overflow-x: auto; border-top`，链接 `min-height: 44px`，滚动条隐藏；`.site-main`/`.page-main` 内边距 24 / 40；区块标题竖排（`gap: 8px; margin-bottom: 18px`），说明左对齐；项目卡 `padding: 0`（与 `.notfound-card { padding: 20px }` 同规则后再覆盖）；文章卡 `padding: 18px 20px; gap: 14px`；项目卡链接 `padding: 14px 16px`；`.ui-card__head` 可换行；页脚左对齐、标语 `display: block`、版权 `order: 4; width: 100%; margin-left: 0`；404 按钮 `flex: 1 1 auto` |
| `(max-width: 480px)`（第一处） | 贡献图月份标签隐藏（`display: none`），格子保留 |
| `(max-width: 400px)`（第一处） | `.spec-table > div` 单列、`gap: 4px` |
| `(max-width: 480px)`（第二处） | 纹理字距 `.22em`、`<b>` 间隔 `.45em`；文章卡与项目卡链接都改为单列 `minmax(0, 1fr)`、`gap: 12px`；文章封面 `order: -1` 成为满宽横幅（`width: 100%; height: auto; max-height: none`）并重新声明 `16/9` 与 `4/3` 比例 |
| `(max-width: 400px)`（第二处） | `.hero-line` 字号降到 `--fs-2xl` |
| `(max-width: 330px)` | `.hero-line` 字号降到 `--fs-xl` |
| `(pointer: coarse)` | `.ui-button` `min-height: 44px`；`.ui-icon-button` 44×44；`.ui-text-link`、`.back-to-top`、`.footer-brand` `min-height: 44px; align-items: center` |
| `(prefers-reduced-motion: reduce)` | `html` `scroll-behavior: auto`；全局 `scroll-behavior` / `transition` / `animation` 全部 `none !important`；单行标题改为 `overflow-x: auto` 并隐藏滚动条，可手动横向拖动 |
| `(forced-colors: active)` | `.ui-card`、`.post-item`、`.explore-item`、`.ui-button`、`.ui-badge`、`.ui-chip` 描边 `CanvasText`；`.ui-button--primary` 用 `ButtonText` 描边与文字、`ButtonFace` 底；`.prose code` / `.prose pre` 描边 `CanvasText` |
| `(hover: none), (pointer: coarse), (prefers-reduced-motion: reduce), (forced-colors: active)`（在 `pages` 层） | `.hero` 光标还原 `auto`，`.hero-spotlight__layer` `display: none` |

## 可访问性

- **跳转链接**：每页 body 第一个可聚焦元素是 `.skip-link`（`href="#content"`），`main#content` 带 `tabindex="-1"` 接收焦点
- **焦点环**：统一 2px `--accent` 实线、2px 偏移、4px 圆角；`:focus-visible` 只在键盘等非指针操作出现；`main:focus` 与 `[hidden]` 规则避免误显
- **语义结构**：每页一个 `h1`（首页为中文行，反色层只有 `aria-hidden` 的英文 `<p>`；文章页为标题；404 为「这个页面不存在。」）；`id` 全页唯一；`<html lang="zh-CN">`，纯英文眉题、导航标签、日期注记、编号等用 `lang="en"` 标注
- **装饰与隐藏**：背景纹理、雾化、反色层、封面 SVG、探索纹样与箭头、项目 sparkline、圆点都带 `aria-hidden="true"`（或 `role="presentation"`）；`.visually-hidden` 提供视觉隐藏但仍可被读屏读到的补充文本（新窗口提示、贡献图统计在 `role="img"` 的 `aria-label` 上）
- **颜色对比**：正文 `--ink` ≥ 7:1，次要文字 / 元信息 / accent ≥ 4.5:1，边框 1.3–1.6:1，浅色深色都满足；反色层内文字与底色就是 `--bg` / `--ink` 互换，对比度不变；强调色在反色层内被强制继承文字色以免跌破 4.5:1
- **动态组件语义**：探索手风琴采用 disclosure 模式（`aria-expanded` + `aria-controls` + `role="region"` + `aria-labelledby`），不做 tab 互斥与 roving `tabIndex`；主题按钮用 `aria-label` 描述当前主题与下一次点击的结果，`title` 提示 Shift 行为
- **动效**：聚光、标题滚动、手风琴展开、平滑滚动在 `prefers-reduced-motion: reduce` 下全部停用；手风琴在堆叠布局下本身就是普通纵向卡片列表
- **粗指针**：触控目标最小 44px；探索卡头部在触屏上两步走（第一次展开、第二次进入），不会误触跳转
- **无 JS 降级**：导航仍是真链接、探索头部直接导航、主题由 `color-scheme: light dark` 跟随系统、主题按钮保持 `hidden`；首页卡片与贡献图是构建期生成的静态 HTML，不依赖脚本

## 组件清单

| 前缀 | 组件 |
| --- | --- |
| `.ui-button*` | 主按钮、次按钮（粗指针 ≥44px） |
| `.ui-icon-button` | 图标按钮（主题切换，36px，粗指针 44px） |
| `.ui-text-link*` | 文字链接（带图标与最小高度） |
| `.ui-card*` | 卡片、卡片头、卡片标题、卡片注记 |
| `.ui-dot*` | 状态圆点（默认 `--ink-3`，`--accent` 强调） |
| `.ui-badge*` / `.ui-chips` / `.ui-chip` | 状态徽标、技术标签 |
| `.ui-tabs` | 顶部导航标签（`is-active` / `aria-current` 下划线） |
| `.theme-icon-sun` / `.theme-icon-moon` | 主题切换图标的显隐（随 `data-theme` 与系统浅色切换） |
| `.site-header` / `.header-inner` / `.wordmark` / `.brand-mark` / `.site-nav` / `.header-tools` | 页头：粘性 52px 高，品牌只保留 28px 的 Z 图标方块，文字品牌名已移除 |
| `.site-main` / `.page-main` | 首页与内容页主区域（纵向 flex 撑满高度、上下内边距） |
| `.site-footer` / `.footer-brand` / `.footer-tagline` / `.copyright` / `.back-to-top` | 页脚：品牌、标语、等宽版权年份、回到顶部 |
| `.ui-container` / `.mono` / `.ui-kicker` / `.ui-label` / `.ui-icon*` / `.svg-sprite` / `.visually-hidden` / `.skip-link` | 工具类（位于 `utilities` 层） |
| `.hero` / `.hero-copy` / `.hero-aside` | Hero 网格、左栏文字区、右栏贡献卡 |
| `.hero-pattern` / `.hero-pattern--inverted` | 全宽 `ziangdotz` 背景纹理及反色层内的同款纹理 |
| `.hero-veil` | 径向雾化独立层（反色层内用 `--ink`） |
| `.hero-spotlight*` | Hero 文字区、全宽反色层与液态胶囊聚光（6 点拖尾 + 双半圆扫掠） |
| `.hero-line*` | 中英双语标题的共享排版（左对齐、同字号同字距） |
| `.contrib-*` | 首页 Hero 的 GitHub 贡献拼格、统计与图例 |
| `.content-section` / `.section-heading` / `.section-title` / `.section-index` / `.section-note` | 首页区块外壳、编号标题与右侧说明 |
| `.explore-*` | 首页探索区：横向手风琴（激活项 `flex: 4` 展开、其余 `flex: 1` 收起为带纹样的窄栏） |
| `.post-item*` / `.post-list` | 首页文章卡片：单列，桌面文案左 / 封面右，≤480px 封面横幅在上 |
| `.project-*` | 首页项目列表：两列网格，每张卡片左文案 / 右开放式提交统计块（≤960px 单列，≤480px 卡片内上下堆叠） |
| `.project-spark*` | 项目面板里的 26 周提交波动图（基线 + 面积 + 折线 + 末点圆点） |
| `.article*` / `.article-toc` / `.prose` | 文章头、导语、元信息、目录、正文排版、页脚 |
| `.spec-table` | 规格表（鹈鹕自行车探索页使用；≤400px 单列） |
| `.notfound-*` | 404 布局：卡片、说明、按钮组、常用链接 |
