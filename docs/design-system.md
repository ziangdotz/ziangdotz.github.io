# 设计系统

> 文档类型：Design System Reference · 读者：前端 / 设计 / 内容作者 · 状态：生效中
>
> 事实来源：`assets/css/style.css`、`assets/js/site.js`、`scripts/sync.cjs`、`tests/site.test.cjs`

本文件是站点 UI 的规范与实现参考：设计 token、级联层、组件、页面模式、响应式、动效与可访问性要求都在这里定义。任何样式或交互改动必须先对照本规范；实现与本文冲突时，要么修改实现，要么通过 ADR / 文档更新明确变更规范，不能留下不一致。

## 规范等级

- **必须（MUST）**：测试或质量门强制的约束；违反会导致 CI 失败或明确的可访问性 / 一致性缺陷。
- **应该（SHOULD）**：默认遵守；偏离时需在 PR 中说明原因与替代方案。
- **可以（MAY）**：允许的设计选择，不构成强制约束。

## 目录

- [级联层](#级联层)
- [调色板](#调色板) · [其他 token](#其他-token) · [对比度契约](#对比度契约)
- [字号、行高、行宽](#字号行高行宽)
- [主题](#主题)
- [Hero 面板](#hero-面板)（含雾化、中英对齐、面板外观、聚光揭示）
- [文章卡片封面](#文章卡片封面)
- [探索区块](#探索区块)
- [项目区块](#项目区块)
- [归档页与筛选](#归档页与筛选)
- [单行标题](#单行标题)
- [状态与交互](#状态与交互)
- [响应式断点](#响应式断点)
- [可访问性](#可访问性)
- [探索详情页独立布局](#探索详情页独立布局)
- [组件清单](#组件清单)
- [维护与变更流程](#维护与变更流程)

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
| `components` | 按钮、图标按钮、文字链接、表单输入/下拉、主题图标、卡片、圆点、徽标、标签、页头、导航 tabs、页脚；**不得写死颜色** |
| `pages` | Hero（纹理、雾化、聚光层、双语标题、贡献卡）、区块标题与「查看全部」链接、项目、文章卡片、探索手风琴、归档页与筛选、文章页与正文、规格表、404 |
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

行宽：文章与探索二级页面的正文与首页保持同一容器宽度（`.ui-container`，1200px）；首页卡片摘要（`.post-item__excerpt`）、归档条目摘要（`.archive-item__excerpt`）、项目描述（`.project-description`）与 404 说明用 `max-width: var(--measure)`（34em，约 34 个汉字）限制行长；区块右侧说明 `.section-note` 默认 `30em`，≤960px 放宽到 `34em`。首页探索卡片不显示摘要/介绍文字，只保留标签、标题、线条插画、模拟预览与底部元信息/入口。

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

`.hero` 是两列网格 `minmax(0, 1.3fr) minmax(320px, 0.7fr)`，`column-gap: 0`、`row-gap: clamp(16px, 2.4vw, 32px)`（行间距只在窄屏堆叠时生效），下边距 `clamp(32px, 5vw, 56px)`；用 `margin-bottom` 而非 `padding`，让共享纹理止步于内容盒。左列没有列间距、紧贴右侧贡献卡，所以左列宽度就是「Hero 减去卡片」的区域，标题在其中水平居中。`cursor: crosshair`、`transform-origin: 50%`、`transition: transform 300ms ease-out`。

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
.hero {
  --hero-veil-center: 32.5% 50%;
}
.hero-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: radial-gradient(
    62% 50% at var(--hero-veil-center),
    color-mix(in srgb, var(--bg) 88%, transparent) 0%,
    color-mix(in srgb, var(--bg) 42%, transparent) 58%,
    transparent 100%
  );
}
```

- 中心默认 `32.5% 50%`：左列占 Hero 宽度的 `1.3 / (1.3 + 0.7) = 65%`，其中心正好在 32.5%，与居中的标题对齐；≤960px 堆叠后标题占满整行并位于顶部 `min-height: 220px` 的文案块中心，中心改为 `50% 110px`
- 起点是 88% 透明度的页面底色而不是不透明实色，核心区纹理仍保留约 12%，不是死白
- 反色层里的雾化改用 `var(--ink)`（`.hero-spotlight__layer .hero-veil`），胶囊滑过时是「深色雾化」而不是页面底色
- 纹理、雾化、文案都是装饰性层，带 `aria-hidden="true"`；HTML 中两者与 `.hero-spotlight__layer` 里的同名元素各出现一次，测试逐项校验

层级从下到上：`.hero-pattern`（0）→ `.hero-veil`（1）与 `.hero-copy`（1）→ `.hero-spotlight__layer`（2）→ `.hero-aside`（3）。层内顺序：`.hero-pattern`（0）→ `.hero-veil`（1）→ `.hero-spotlight__inner`（2），英文行 `.hero-spotlight__text`（1）压在纹理上。

左侧 `.hero-spotlight` 只是文字区（无边框、无底色、无圆角），内含 `h1`（中文行，唯一标题）。反色层不属于左栏：它是 Hero 的直接子元素 `.hero-spotlight__layer`（`aria-hidden`，`inset: 0`），覆盖整个 Hero，只含英文行。

### 中英对齐

两行都是居中的文本，共用 `.hero-line`：`letter-spacing: 0`、`text-align: center`、同一 `--fs-display` 与 `--lh-tight`、`white-space: nowrap`。前缀（「你好，我是」/「Hello, I'm」）是 `display: inline-block; inline-size: 5em; text-align: right`，按较长中文前缀的宽度预留固定盒子，与名字之间仍只有一个自然空格、没有额外 `margin` 或网格列。这样中英两行的行盒宽度完全一致，居中后名字的起点也逐像素对齐，而不是只对齐某一侧。中文行末尾的句点是 `.accent`（`var(--accent)`）；反色层内 `.accent` 继承文字色，因为主色在反色底上过不了 4.5:1。

反色层内部用 `.hero-spotlight__inner` 复刻 Hero 的网格（`minmax(0, 1.3fr) minmax(320px, 0.7fr)`，同样 `column-gap: 0`），英文行放在第一列，因此它精确落在中文行上；≤960px 时两边同时塌成单列，并补一行 `grid-template-rows: minmax(220px, auto) 1fr` 让英文行留在文字区那一行（`.hero-spotlight__text { grid-row: 1 }`、`.hero-spotlight { min-height: 220px }`）。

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

- 结构：`.explore-accordion`（`display: flex; gap: 10px`，固定 `height: 480px`）内每张 `.explore-item` 同时承载「头部」「线条插画」「正文」——头部是 `<a>`（真链接），正文 `role="region"` 只包含模拟页面预览与底部元信息 / 入口，不放摘要、kicker、目录等介绍文字，也不再有独立预览面板
- 卡片外观：`--surface`、`1px solid var(--border)`、`--radius-md`、`--shadow-card`、`padding: 20px`、`overflow: hidden`、`cursor: pointer`；过渡 `flex 500ms cubic-bezier(0.23, 1, 0.32, 1), border-color 160ms, background-color 160ms`
- 收起态：`padding-inline: 20px; align-items: center`，顶部是标签（`.explore-item__tag`）与**强制单行**的标题，下面是极简**网站 / 桌面工具线条插画** `.explore-item__art`（`640×460` 宽幅画布内联 SVG，`preserveAspectRatio="xMinYMid slice"`：窄栏只裁切显示同一画布左侧一部分，保持原窄显示效果，组件坐标与展开态完全一致，不重排）；`EXPLORE_MOTIFS` 只有两组母题，由 `exploreMotif(item)` 按条目在完整探索列表中的固定位置选定（站点筛选 / 切片不影响），同一 item 在首页窄栏、展开预览与归档封面始终是同一套图；每组由数十个精炼细线图元组成（浏览器 / 桌面工具框架、细线图标、胶囊按钮、卡片、图表、输入框、滑块、开关等，统一按 8px 基准间距对齐）、`stroke-width: 0.9` 的 `currentColor` 细线（重点标题线 1.6px）、`--ink-3`、`opacity: 0.72`、`margin-top: 12px`、`flex: 1 1 0`，铺满窄栏并随卡片高度伸展）；不再有底部展开箭头 `.explore-item__cue`；正文 `.explore-item__body` 为 `flex: 0 1 0; opacity: 0; visibility: hidden`，收起卡 hover 时底色变 `--surface-2`
- 标题的单行滚动机制见下方「单行标题」一节，与项目区共用；收起态标题 `--fs-base`、`--lh-snug`
- 展开态：`.is-active` 为 `flex: 4 1 0`、描边 `--border-strong`；标签变 `--accent-hover`；标题放大到 `--fs-2xl` 且 `letter-spacing: -0.02em`；线条插画 `flex-grow: 0; margin-top: 0; opacity: 0` 把空间让给正文；正文 `flex-grow: 1; margin-top: 10px; opacity: 1; visibility: visible` 淡入（`opacity 220ms ease 240ms`，等宽度过渡过半才出现）
- 页面预览占位：`.explore-item__preview` 位于 `.explore-item__body` 首位（摘要与旧 kicker / outline 已全部移除），`data-explore-preview="mock"`、`aria-hidden="true"`，内联 SVG `viewBox="0 0 640 460"` 绘制的是**与收起态完全同一画布、同一坐标的完整画面**（`exploreMotif(item)`，网站或桌面工具）：收起态只是该画布经 `xMinYMid slice` 的左侧裁切，展开后按卡片宽度铺满并把右侧被裁掉的窗口内容完整补出来，组件位置一一对应不再错位；桌面端 `flex: 1 1 0; min-height: 0; width: 100%` 吃掉卡片剩余高度（在 480px 卡片中约 325px 高、452px 宽），容器 `--surface-2` 底 + `--border` 描边 + `--radius-md`、`--ink-3` 线条，初始 `opacity: 0; transform: translateY(6px) scale(0.985)`，激活后 `opacity: 1; transform: none`（`opacity 220ms ease 180ms`、`transform 360ms cubic-bezier(0.23, 1, 0.32, 1) 160ms`）——展开时线条插画退场、页面预览占据卡片主体；后续工作流可直接把 mock SVG 替换为真实页面截图，保留相同 `data-explore-preview` 钩子与容器
- 正文内部：`display: flex; flex-direction: column; gap: 8px`，仅依次包含 `.explore-item__preview` 页面预览与底部 `.explore-item__foot`（`margin-top: auto; padding-top: 8px`，左侧月份 `.explore-item__meta`、右侧 `.ui-text-link.explore-item__open`，本地条目为「进入探索页面」+ 单个 `icon-arrow-right` 图标，配置 `link:` 的外部条目为「打开外部链接」+ 单个 `icon-arrow-up-right` 图标；图标后不得再出现字面量 `>`）；摘要 `.explore-item__summary`、`.explore-item__kicker`、`.explore-item__outline` 均已移除，卡片内不显示任何介绍文字
- 过渡：只动画 `flex` / `flex-grow` / `font-size` / `letter-spacing` / `margin-top` / `opacity` / `transform`，`500ms cubic-bezier(0.23, 1, 0.32, 1)`，与 MiMo 一致；不动 `width`，避免每帧重排；`prefers-reduced-motion` 下由全局规则关闭过渡与动画
- 交互（与 MiMo 产品矩阵一致）：
  - **hover 展开**：鼠标（或手写笔悬停）移入收起卡即展开；移出**不折叠**，最后碰过的那张保持展开——MiMo 也没有 `onMouseLeave`
  - **用 `pointermove` 而非 `pointerenter` 触发**：展开会让同排卡片重新分配宽度，布局在静止光标下移动，Chromium 会对滑到光标下的另一张卡补发 `pointerenter`，形成连锁展开、最终停在错的卡上；`pointermove` 只在真实移动时触发，重排不会引发它
  - `pointerType` 只接受 `mouse` / `pen`，`buttons !== 0` 时跳过（手指拖动滚动不会误展开）
  - **键盘**：`focus` 且 `:focus-visible` 时展开，作为 hover 的等价物；方向键（←/→/↑/↓ 循环）/ Home / End 在头部间移动并聚焦，`Escape` 收起整排；Enter 激活链接并在新标签页打开
  - **点击**：每个探索条目都在**新标签页**打开。头部是原生 `target="_blank" rel="noopener noreferrer"` 链接，底部入口同样；点击卡片非链接区域由脚本 `window.open(head.href, '_blank', 'noopener,noreferrer')` 跟随同一目标。悬停 / 键盘焦点只负责预览展开；带修饰键的链接点击交给浏览器原生行为
  - 每个探索链接（头部、底部、探索归档卡）都追加 `.visually-hidden` 的「（新窗口打开）」；无 JS 时头部与底部仍是原生新标签页链接，页面完全可用
- 可访问性：用 **disclosure** 而非 tab 模式——头部 `aria-expanded` + `aria-controls`，正文 `role="region"` + `aria-labelledby`；不做 roving `tabIndex`，因为各个面板是并列的独立内容，不是互斥视图。卡片 `overflow: hidden` 会裁掉外描边，所以头部 `:focus-visible` 用 `outline-offset: -2px`，并用 `.explore-item:has(.explore-item__head:focus-visible) { border-color: var(--accent) }` 把整张卡的描边也标出来
- 响应式：≤960px 改为纵向堆叠（`flex-direction: column`，`height: auto`），卡片等宽（`.explore-item, .explore-item.is-active { flex: 1 1 auto }`），线条插画隐藏；此时卡片没有固定高度，正文改用 `flex: 0 0 auto` 按内容撑开（否则 `flex-basis: 0` 会把正文压成 0），且只有激活卡 `display: flex`，收起卡正文直接不占位；激活卡仍显示 `.explore-item__preview` 模拟页面预览（`flex: 0 0 auto; width: 100%; max-width: 520px; aspect-ratio: 320 / 230`，最高约 374px）；收起卡 `align-items: stretch; padding-inline: 20px`，标题恢复为完整换行；预览容器固定 `aspect-ratio: 640 / 460`（与 `viewBox` 一致），最高约 374px

## 项目区块

项目区块不再手写，而是按 GitHub 公开仓库生成：

- 数据来自 `assets/data/repos.json`（`npm run repos` 抓取 `api.github.com/users/ziangdotz/repos` 与每个仓库 `commits?per_page=1` 的最新 commit SHA）
- 只收录**公开、非 fork** 的仓库；归档仓库保留但排在最后，并标注「已归档」
- 每行是一条**左右两栏**的卡片，两列网格依次排列所有仓库；整卡是 `<article class="project-item" data-repo="…">`，内层 `.project-item__inner` 才是两栏网格；仓库名与最新提交编号各是独立链接（不能互相嵌套）
- 卡片外观：`.project-item` 为 `--surface`、`1px solid var(--border)`、`--radius-md`、`--shadow-card`，悬停底色 `--surface-2`、描边 `--border-strong`；`.project-item__inner` 是 `grid-template-columns: minmax(0, 1fr) clamp(200px, 42%, 260px); align-items: stretch; gap: 14px 20px; height: 100%; padding: 16px 18px`；`.project-item__link` 只包标题（`display: block; color: inherit; text-decoration: none`），新窗口外链带 `target="_blank" rel="noopener noreferrer"` 与 `.visually-hidden` 的「（新窗口打开）」
- 左栏（`.project-item__body`，`display: flex; flex-direction: column; gap: 6px`）：
  1. 头部 `.project-item__head`：`PROJECT / 001`（等宽、`--ink-3`、`lang="en"`）+ 状态徽标（`.ui-badge`，活跃项为 `.ui-badge--accent` 带 `--accent` 圆点；归档项为普通徽标带 `--ink-3` 圆点），有 star 时再加一个 `★ N` 徽标
  2. 仓库名 `.project-item__title`（`--fs-lg` 17px、600、`letter-spacing: -0.01em`、**强制单行**，溢出时横向滚动，与探索区共用同一套 `.title-text` 机制）；悬停标题链接时标题变 `--accent-hover`，下划线画在内层 `.project-item__title-text` 上
  3. 最新提交 `.project-description`（显示该仓库最新一次 commit 的 7 位短编号，并链接到该 commit 的 GitHub 页面：`最新提交 <a class="project-commit" href="…/commit/<sha>" target="_blank" rel="noopener noreferrer"><span class="mono" lang="en">abc1234</span><span class="visually-hidden">（新窗口打开）</span></a>`；`.project-description` 为 `--ink-2`、`--fs-sm`、`--lh-relaxed`、`max-width: var(--measure)`；`.project-commit` 用 `--accent`、常驻无下划线，悬停变 `--accent-hover` 并出现下划线，粗指针下 `min-height: 44px`；快照里没有 commit 编号时回退为语言/许可/活跃度拼成的一句真实事实）
  4. 语言/许可/topics 标签 `.ui-chips`（`margin-top: auto; padding-top: 4px` 压到栏底，`aria-hidden="true"`，信息已在正文中）
- 右栏（`.project-item__panel`，`clamp(200px, 42%, 260px)`）：一块**无边框、无底色、`padding: 0`** 的开放式统计块（`display: flex; flex-direction: column; justify-content: space-between; gap: 6px`），读作卡片的一部分而不是嵌套盒子
  1. 头部 `.project-item__panel-head`：「提交活跃度」`.project-item__label`（`--ink-3`、`--fs-2xs`、字距 `.06em`）+ 右侧推送月份 `.project-item__pushed`（等宽、`lang="en"`）
  2. 中部：26 周提交 sparkline（`220×44` SVG：`--border` 基线 + `--accent` 14% 透明度面积 + `--accent` 折线 + 末点圆点；悬停时折线与圆点变 `--accent-hover`）
  3. 底部：`.project-item__panel-foot` 大号总数 `N`（`.project-spark__stat`，`--fs-lg` 600）+ 「次提交 / 26 周」（`.project-spark__unit`，`--ink-3`）；总数为 0 或拿不到数据时整块省略，改显示 `.project-item__panel-empty`「暂无提交记录」
- 两栏 `align-items: stretch`，面板高度始终等于文案栏
- **提交波动图**：`renderSparkline()` 用 `stats/participation` 的 26 个周桶画 220×44 的 SVG，按仓库自身峰值缩放（非零周至少留 10% 高度，单次提交也可见）；总数为 0 或拿不到数据时整块省略，不画假平线
- 状态徽标由推送时间推导：归档仓库显示「已归档」，否则近 6 个月内有推送显示「持续迭代」，再否则「暂停维护」
- **归档态**：`.project-item--archived` 底色用 `--surface-2`、标题 `--ink-2`、sparkline 的折线/圆点/面积改用 `--ink-3`；卡片仍可点击，只是视觉上读作冻结，而不是禁用
- 布局：`.project-grid` 是两列 `repeat(2, minmax(0, 1fr))`，`gap: 12px`；≤960px 塌成单列（卡片变宽，左右布局仍成立）；≤720px `.project-item__inner` 内边距收紧到 `padding: 14px 16px`；≤480px 卡片内两栏改为单列 `minmax(0, 1fr)`、`gap: 12px` 上下堆叠
- 快照只保留卡片用到的字段（name / description / language / topics / stars / license / pushed / url / commit / weekly），上游改结构时在抓取脚本里报错，而不是让页面悄悄变空；`commit` 保存 40 位完整 SHA，抓取失败时沿用上一次快照里的编号，`--file` 离线解析也保留已提交的编号

## 归档页与筛选

首页只预览各集合前 N 项（文章 4、项目 4、探索 5）；完整列表由 `scripts/sync.cjs` 生成在根级 `writing.html`、`explore.html`、`projects.html`，三个页面复用 `renderShell()` 的页头、页脚、sprite、主题引导与 `archive-page` 布局：

- **导航当前态**：归档页导航不用 `data-section`，由 `renderShell({ theme })` 在对应 tab 上输出 `aria-current="location"`；tab 的 `href` 仍指向 `/index.html#writing` 等首页锚点
- **页面头部**：`.ui-kicker` + 唯一 `h1#archive-heading`（「全部文章」/「全部探索」/「全部项目」）+ `.article-lede` 导语；页脚返回链接指向对应首页锚点
- **标题区「查看全部」**：首页 `.section-heading` 改为 `.section-title` + `.section-aside` 两栏；`.section-aside` 竖向排列，`.section-more`（`.ui-text-link`）位于说明文字 `.section-note` 之上，字号 `--fs-xs`、行高 `--lh-label`、`min-height: 0`，与说明行合计不超过左侧眉题 + `h2` 的高度，不撑高标题行；只有集合总数大于上限时才输出「查看全部 N 篇 / 个 / 条 →」链接（粗指针下仍由 `.ui-text-link` 保证 44px 触控目标）
- **工具栏**：`.archive-toolbar` 是带 `aria-label="筛选…"` 的 `role="search"` 区域，在生成 HTML 中带 `hidden`，由 `site.js` 的 `initArchiveFilters()` 显示；包含 `.archive-toolbar__row`（搜索框 `.ui-input.archive-search__input`、按需出现的 `.ui-select` 语言/状态下拉；没有下拉时单独存在的 `.archive-search` 以 `flex: 0 1 560px` 限宽，≤720px 恢复整行）、`fieldset.archive-fieldset` 内的 `.ui-chip.archive-chip` 标签 chips（`display: block` 让 legend 与 chips 保持 6px 标签间距）、`.archive-toolbar__actions` 内的 `[data-archive-count]` 计数与 `.ui-button.archive-reset` 清除按钮；空状态 `.archive-empty` 初始 `hidden`（其内的 `button.ui-text-link.archive-empty__reset` 随父级隐藏）
- **卡片形态**：文章归档用 `.archive-list` 单列与 `.archive-item` / `.archive-item__link` 行卡片（同标签页打开）：左侧 `.archive-item__body`（标签、`h2` 标题、摘要、元信息），右侧复用 `.post-item__cover` 封面区域（文章复用 `renderCover()`：`16:9` 为 `160×90`，`4:3` 为 `120×90`）；≤720px 收紧为 `padding: 18px 20px; gap: 14px`，≤480px 改单列且 `.archive-item .post-item__cover { order: 0 }` 保持文案在上、封面在下。探索归档用 `.archive-list.archive-list--explore` 三列卡片网格（`repeat(3, minmax(0, 1fr))`；≤960px 两列、≤480px 单列）：每张卡仍用 `.archive-item` / `.archive-item__link`，内部改为纵向 flex（`padding: 18px 20px; gap: 14px`），左侧 `.archive-item__body` 在下、探索封面 `.post-item__cover` 以 `order: -1` 在上并铺满卡宽保持 `16:9`，元信息贴底对齐；封面由 `renderExploreCover()` 将同一份 `640×460` 母题画布经 `<g transform="translate(...) scale(...)">` 等比缩小居中进 `160×90` 的 `viewBox`（`currentColor` 精简 SVG，不重排坐标），与首页窄栏、展开预览共用同一套 `vector-effect: non-scaling-stroke` 屏幕线宽：默认 0.9px、标题线 1.6px、代码行 1.4px，不因 `160×90` 封面被放大到约 330px 宽而变粗；探索归档封面底色 `--surface-2`、线条 `--ink-3`，与首页线条插画的视觉重量一致。探索归档整卡为 `<a target="_blank" rel="noopener noreferrer">`（目标为 `exploreHref(item)`，支持 `link:` 外链）并带 `.visually-hidden` 新窗口提示；文章归档仍同标签页直链本地 `index.html`。首页探索手风琴的卡片同样直链各自页面或外链并在新标签页打开
- **项目归档**：复用 `.project-grid` 两列网格与 `renderProjectCard(..., { filterable: true })`，每张 `.project-item` 增加 `data-archive-item`、`data-facets`（topics）、`data-search`、`data-language`、`data-status`；状态码由 `projectStatus()` 推导为 `active` / `paused` / `archived`
- **数据属性**：文章/探索卡片带 `data-facets`（JSON 数组）与 `data-search`（小写、空白折叠的搜索文本）；筛选完全在服务端已渲染的卡片上原地切换 `hidden`，不重新请求、不移动 DOM
- **交互语义**：标签多选之间为 OR、搜索按空白拆词后为 AND、项目语言与状态精确匹配，三类条件再 AND 组合；计数在无筛选时为「共 N 篇/个/条…」，有筛选时为「显示 M / 共 N …」，原生搜索框的 `search` 事件（× / Escape / Enter）立即应用、`input` 120ms 防抖；结果为 0 时隐藏列表并显示 `.archive-empty`，清除按钮在无筛选时 `disabled`，点击可重置搜索、标签、语言与状态；从空状态或工具栏触发重置后焦点移交首张恢复卡片，避免落在被隐藏或禁用的按钮上
- **URL 同步**：`syncUrl()` 用 `URLSearchParams` 生成 `q`、可重复的 `tag`、`lang`、`status`，通过 `history.replaceState` 更新地址栏（失败时静默降级为原地筛选）；初始化时从 `location.search` 恢复搜索、标签（只接受当前页面存在的 facets）、语言与状态
- **无 JS 降级**：工具栏、空状态保持 `hidden`，清除按钮带 `disabled`（JS 接管前不可点），全部卡片默认可见且整卡链接可直接打开；`prefers-reduced-motion` 下工具栏/chip 过渡被全局关闭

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

- **悬停**：`.post-item`、`.project-item`、`.explore-item`、`.archive-item` 描边从 `--border` 变 `--border-strong`；文章卡、归档卡与项目卡底色从 `--surface` 变 `--surface-2`，探索卡仅未激活项（`:not(.is-active):hover`）变底色，文章卡与归档行封面描边同步加深；`.ui-card` 是静态面板，没有 hover 规则；`.ui-text-link`、`.article-toc a`、`.article-footer a` 悬停变 `--accent-hover` 并出现下划线，项目卡标题悬停变 `--accent-hover`、下划线加在内层 `.title-text`，项目卡悬停时 sparkline 折线与圆点变 `--accent-hover`，最新提交链接 `.project-commit` 悬停变 `--accent-hover` 并出现下划线；`.back-to-top` 悬停变 `--ink` 并出现下划线；`.prose a` 下划线常驻，悬停只把颜色改为 `--accent-hover`；`.ui-icon-button` 悬停加 `--border` 描边、`--surface-2` 底与 `--ink` 字（`.theme-toggle` 例外：悬停只换 `--surface-2` 底与 `--ink` 字，描边保持透明，不画外围矩形框）；按钮底色 `--surface-2`、描边 `--border-strong`；主按钮悬停改 `--accent-hover` 底与 `--accent-contrast` 字
- **焦点**：`base` 层对 `:where(a, button, input, select, textarea, summary):focus-visible` 统一给 `outline: 2px solid var(--accent); outline-offset: 2px; border-radius: var(--radius-sm)`；`main:focus { outline: none }` 是因为 `main` 带 `tabindex="-1"` 只作 skip link 落点；探索卡头部因父级裁剪改为 `outline-offset: -2px` 并给整卡 accent 描边；`.skip-link:focus` 从 `top: -80px` 滑入
- **导航当前态**：首页四个 tab 用 `data-section` 对应区块 id（`overview` → `writing` → `projects` → `explore`），同一时刻恰好一个带 `aria-current="location"` 与 `.is-active`，下划线由 `.ui-tabs a.is-active::after` / `.ui-tabs a[aria-current]::after` 画在 tab 底部 2px 的 `--accent`；内容页由生成器在 `writing` / `projects` / `explore` 上输出 `aria-current="location"`（无 `data-section`，不参与 scrollspy）；三个归档页同样不带 `data-section`，但以 `theme` 在对应 tab 上输出唯一的 `aria-current="location"`
- **Scroll spy**（`initScrollSpy`）：不用 `IntersectionObserver`，而是按位置计算——阅读线为 `header 高度 + 24px`，取最后一个顶边越过阅读线的区块；滚到底部时强制激活最后一个区块，保证末段 tab 一定能高亮；点击 tab 或 `hashchange` 后先立即置为当前，并在 900ms 内忽略滚动更新，让平滑滚动不被中途的其他区块抢走高亮；用 `requestAnimationFrame` 合并同一帧内的多次 `scroll`/`resize`
- **年份**：`[data-current-year]` 由 `site.js` 在 `DOMContentLoaded` 时写成当前年份；HTML 里预写 `2026` 作为无 JS 时的值
- **归档 / 暂停维护**：不写 `disabled`，链接保持可点；归档只换底色、标题与 sparkline 颜色，状态徽标用中性样式；活跃项用 `--accent-soft` 底 + `--accent-hover` 字
- **图标**：页内所有图标来自每页内联的 `<svg class="svg-sprite">`（`aria-hidden`、零尺寸）里的 `<symbol>`，用 `<use href="#icon-*">` 引用；`.ui-icon` 默认 16px、描边 `currentColor`、`stroke-width: 1.7`、圆角端点；`.ui-icon--sm` 13px；纯装饰的图标带 `aria-hidden="true"`，新窗口外链在链接内追加 `.visually-hidden` 的「（新窗口打开）」
- **贡献图交互**：`.contrib-graph` 为 `position: relative`；`sync.cjs` 为每个 `.contrib-cell` 输出 `data-level`、`data-date`、`data-count` 与 `title="${date} · N 次贡献 / 无贡献"`，`site.js` 的 `setupContributionTooltip()` 在悬停（`pointerover`，忽略触屏）、按下（`pointerdown`）时显示 `.contrib-tooltip`（绝对定位、`--ink` 底 / `--bg` 字、`--fs-2xs` 等宽数字、`pointer-events: none`，靠近边缘时钳制在图表内、顶部不足则翻到格子下方），并响应 `pointerleave`、外部 `pointerdown`、`Escape`、滚动、缩放与 `focusout` 隐藏；增强后移除原生 `title` 避免双重提示，无 JS 时保留 `title` 作为原生回退；刷新重绘后调用 `syncTooltip()` 同步新格子
- **贡献卡刷新**：Hero 贡献卡头部右侧是 `.contrib-refresh`（`inline-flex; gap: 4px`），包着 `updated` 日期注记与 28×28 的 `.ui-icon-button.contrib-refresh__button`（`aria-label` / `title` 为「刷新 GitHub 贡献」，内联 `#icon-refresh` 图标）。按钮在 HTML 中带 `hidden`，由 `site.js` 绑定处理函数后才显示，无 JS 时不出现。点击后禁用按钮并设 `aria-busy="true"`，图标以 `contrib-spin 900ms linear infinite` 旋转、颜色变 `--accent-hover`；同时注记本身切换为更新状态 `updating…`（`data-state="updating"`，颜色 `--accent-hover`），成功后改写为 `updated YYYY.MM.DD HH:MM:SS`（`data-state="updated"`，颜色 `--ink-2`），失败则恢复刷新前的注记。`prefers-reduced-motion` 下全局禁用动画，`forced-colors` 下按钮描边与注记状态色用 `CanvasText`，粗指针下自动套用 `.ui-icon-button` 的 44×44。错误提示与线上说明写入卡片底部 `<p class="contrib-refresh__status" role="status" aria-live="polite">`（`--fs-2xs` / `--lh-label`、`--ink-3`，空时 `display: none`，错误态 `data-state="error"` 用 `--accent-hover`，强制颜色下用 `CanvasText`）。本地预览时按钮 `POST /__refresh` 触发 `contributions → repos → sync → build`，随后同源重读 `assets/data/contributions.json` 与 `assets/data/repos.json`（均 `no-store`），同时重绘贡献拼格与项目卡的最新 commit 链接，注记取当前本地时间；线上只重读已部署的两份快照并同样重绘（贡献卡重绘逻辑与 `sync.cjs` 的 26 周窗口、月份跨度、统计和 `aria-label` 一致，项目卡按 `data-repo` 匹配快照并用 `site.js` 里的 `REPO_ORIGIN` 拼接 commit 链接，脚本不含 URL 字面量），注记保持贡献快照日期

## 响应式断点

所有媒体查询都在 `@layer overrides`，按源文件出现顺序：

| 查询 | 主要变化 |
| --- | --- |
| `(max-width: 960px)` | 探索归档 `.archive-list--explore` 降为两列网格；Hero 与 `.hero-spotlight__inner` 塌成单列（层内补 `grid-template-rows: minmax(220px, auto) 1fr`，英文行 `grid-row: 1`，`.hero-spotlight` `min-height: 220px`）；探索手风琴纵向堆叠（`height: auto`、卡片 `flex: 1 1 auto`、收起卡 `align-items: stretch; padding-inline: 20px`、标题恢复换行并关闭滚动动画、线条插画 `.explore-item__art` `display: none`、正文 `flex: 0 0 auto; display: none`，仅激活卡 `display: flex`）；`.section-note` 放宽到 `34em`；项目网格单列；纹理字号 `clamp(24px, 5vw, 42px)` |
| `(max-width: 720px)` | `--page-gutter: 16px`、`--nav-height: 40px`、`--scroll-offset: calc(var(--nav-height) + 44px + 20px)`；页头高度 auto、`.header-inner` 允许换行；导航 `order: 3; width: 100%; height: 44px; overflow-x: auto; border-top`，链接 `min-height: 44px`，滚动条隐藏；`.site-main`/`.page-main` 内边距 24 / 40；区块标题竖排（`gap: 8px; margin-bottom: 18px`），说明左对齐、`.section-aside` 左对齐；归档工具栏收紧内边距并纵向排布（`.archive-toolbar__row` 拉伸、搜索框占满一行，包括单独搜索框取消 560px 上限、语言/状态下拉等分换行）；项目卡 `padding: 0`（与 `.notfound-card { padding: 20px }` 同规则后再覆盖）；文章卡 `padding: 18px 20px; gap: 14px`；项目卡 `.project-item__inner` `padding: 14px 16px`；`.ui-card__head` 可换行；页脚左对齐、标语 `display: block`、版权 `order: 4; width: 100%; margin-left: 0`；404 按钮 `flex: 1 1 auto` |
| `(max-width: 480px)`（第一处） | 贡献图月份标签隐藏（`display: none`），格子保留 |
| `(max-width: 400px)`（第一处） | `.spec-table > div` 单列、`gap: 4px` |
| `(max-width: 480px)`（第二处） | 纹理字距 `.22em`、`<b>` 间隔 `.45em`；文章卡与项目卡 `.project-item__inner` 都改为单列 `minmax(0, 1fr)`、`gap: 12px`；文章归档行卡片 `.archive-item__link` 同样改为单列（`gap: 12px; padding: 18px 20px`），封面移到文案下方；探索归档 `.archive-list--explore` 降为单列画廊卡片，并在 `overrides` 层以 `.archive-list--explore .archive-item__link .post-item__cover { order: -1 }` 覆盖通用归档规则，保持封面在上；文章封面 `order: -1` 成为满宽横幅（`width: 100%; height: auto; max-height: none`）并重新声明 `16/9` 与 `4/3` 比例 |
| `(max-width: 400px)`（第二处） | `.hero-line` 字号降到 `--fs-2xl` |
| `(max-width: 330px)` | `.hero-line` 字号降到 `--fs-xl` |
| `(pointer: coarse)` | `.ui-button` `min-height: 44px`；`.ui-icon-button` 44×44；`.ui-text-link`、`.back-to-top`、`.footer-brand`、`.project-commit`、`.archive-chip` `min-height: 44px; align-items: center`；`.ui-input`、`.ui-select` `min-height: 44px` |
| `(prefers-reduced-motion: reduce)` | `html` `scroll-behavior: auto`；全局 `scroll-behavior` / `transition` / `animation` 全部 `none !important`；单行标题改为 `overflow-x: auto` 并隐藏滚动条，可手动横向拖动 |
| `(forced-colors: active)` | `.ui-card`、`.post-item`、`.archive-item`、`.archive-toolbar`、`.archive-empty`、`.ui-input`、`.ui-select`、`.explore-item`、`.ui-button`、`.ui-badge`、`.ui-chip` 描边 `CanvasText`；`.ui-button--primary` 用 `ButtonText` 描边与文字、`ButtonFace` 底；`.contrib-refresh__button` 描边 `CanvasText`；`.contrib-tooltip` 用 `Canvas` 底 / `CanvasText` 字与 `CanvasText` 描边；`.contrib-refresh [data-contrib-updated][data-state]` 与 `.contrib-refresh__status[data-state='error']` 文字 `CanvasText`；`.prose code` / `.prose pre` 描边 `CanvasText` |
| `(hover: none), (pointer: coarse), (prefers-reduced-motion: reduce), (forced-colors: active)`（在 `pages` 层） | `.hero` 光标还原 `auto`，`.hero-spotlight__layer` `display: none` |

## 可访问性

- **跳转链接**：共享页面（首页、404、文章、归档）body 第一个可聚焦元素是 `.skip-link`（`href="#content"`），`main#content` 带 `tabindex="-1"` 接收焦点；探索详情页为独立布局，模板同样包含 skip link 与 `main#content`，由页面源维护
- **焦点环**：统一 2px `--accent` 实线、2px 偏移、4px 圆角；`:focus-visible` 只在键盘等非指针操作出现；`main:focus` 与 `[hidden]` 规则避免误显
- **语义结构**：每页一个 `h1`（首页为中文行，反色层只有 `aria-hidden` 的英文 `<p>`；文章页为标题；探索详情页由 `page.html` 自带标题；404 为「这个页面不存在。」）；`id` 全页唯一；`<html lang="zh-CN">`，纯英文眉题、导航标签、日期注记、编号等用 `lang="en"` 标注
- **装饰与隐藏**：背景纹理、雾化、反色层、文章封面 SVG、探索线条插画与页面预览、项目 sparkline、圆点都带 `aria-hidden="true"`（或 `role="presentation"`）；`.visually-hidden` 提供视觉隐藏但仍可被读屏读到的补充文本（新窗口提示、贡献图统计在 `role="img"` 的 `aria-label` 上）
- **颜色对比**：正文 `--ink` ≥ 7:1，次要文字 / 元信息 / accent ≥ 4.5:1，边框 1.3–1.6:1，浅色深色都满足；反色层内文字与底色就是 `--bg` / `--ink` 互换，对比度不变；强调色在反色层内被强制继承文字色以免跌破 4.5:1
- **动态组件语义**：探索手风琴采用 disclosure 模式（`aria-expanded` + `aria-controls` + `role="region"` + `aria-labelledby`），不做 tab 互斥与 roving `tabIndex`；主题按钮用 `aria-label` 描述当前主题与下一次点击的结果，`title` 提示 Shift 行为；归档筛选器是带 `aria-label` 的 `role="search"` 区域，用原生 `label` 关联搜索框与下拉、`fieldset/legend` 分组标签 chips（`type="button"` + `aria-pressed`）、`role="status"` 播报结果计数，清除按钮只重置筛选不改 URL 历史并从空状态/工具栏把焦点移回首张恢复卡片
- **动效**：聚光、标题滚动、手风琴展开、平滑滚动在 `prefers-reduced-motion: reduce` 下全部停用；手风琴在堆叠布局下本身就是普通纵向卡片列表
- **粗指针**：触控目标最小 44px；探索卡在触屏上没有 hover，点击卡片 / 头部 / 底部入口直接在新标签页打开（不再需要先展开再进入）；归档 chip、搜索框与下拉同样满足 ≥44px
- **无 JS 降级**：导航仍是真链接、探索头部与底部直接以新标签页打开（原生 `target="_blank"`）、主题由 `color-scheme: light dark` 跟随系统、主题按钮保持 `hidden`；首页卡片与贡献图是构建期生成的静态 HTML，不依赖脚本；归档页工具栏保持隐藏、全部卡片可见可点，首页「查看全部」链接也由构建期生成

## 探索详情页独立布局

探索条目在首页 / 归档卡片中于新标签页打开，详情页不再受全站 header / footer 模板约束（决策背景见 [ADR 0004](decisions/0004-explore-bare-layout.md)）：

- **生成范围**：`scripts/sync.cjs` 以 `renderShell({ layout: 'bare' })` 只生成文档头（`<title>` / description / canonical / OG / Twitter、JSON-LD、主题引导脚本、共享 CSS / `site.js`、可选的 `page.css` / `page.js`），`<body>` 完全来自 `pages/explore&experiments/<标题>/page.html`。
- **不注入的内容**：全站 `.site-header`、`.site-footer`、内联图标 sprite、文章 `.article-header` / `.article-footer`、默认返回链接与 `.prose` 外层都由页面源自行决定；模板 `templates/explore.html` 提供一版含 `<main id="content">`、唯一 `<h1>`、`.prose` 与 skip link 的独立页面起点，不含页内 footer 或返回 label，可直接改写或替换为完全不同的自定义布局。
- **保留的约定**：`page.html` 必须保留唯一 `<h1>`、唯一 `id`；本地资源使用根绝对路径（`/assets/...`、`/assets/page.css` 等）；可选 `page.css` / `page.js` 仍自动引入；主题通过 `<head>` 引导脚本与 `color-scheme` 跟随已保存偏好 / 系统，页面可自行决定是否放置主题切换按钮；`tests/site.test.cjs` 校验其元信息、链接、h1 / id、主题引导与构建产物，但**不再要求**探索详情页共享全站 header / footer。
- **与共享页的区别**：首页、404、文章详情页与归档页继续共享 `renderShell()` 生成的页头页脚；文章详情页的 `.article-footer` 只保留「持续更新」，不再注入「返回全部文章」label；归档页仍保留返回首页的入口；探索详情页只要页面源码与 head 元信息一致即可，不含页内 footer 或返回 label，支持完全不同的视觉与结构。无 JavaScript 时它仍是完整静态 HTML，自身内容可直接阅读。

## 组件清单

| 前缀 | 组件 |
| --- | --- |
| `.ui-button*` | 主按钮、次按钮（粗指针 ≥44px）；归档页「清除筛选」复用次按钮样式 |
| `.ui-input` / `.ui-select` | 表单输入与下拉（`components` 层，仅引用 token；粗指针 ≥44px），归档工具栏使用 |
| `.ui-icon-button` | 图标按钮（主题切换 36px、贡献卡刷新 28px，粗指针 44px）；`.theme-toggle` 悬停不显示描边 |
| `.ui-text-link*` | 文字链接（带图标与最小高度）；`padding` / `border` / `background` 归零，可直接用于 `button`（如空状态清除筛选） |
| `.ui-card*` | 卡片、卡片头、卡片标题、卡片注记 |
| `.ui-dot*` | 状态圆点（默认 `--ink-3`，`--accent` 强调） |
| `.ui-badge*` / `.ui-chips` / `.ui-chip` | 状态徽标、技术标签 |
| `.ui-tabs` | 顶部导航标签（`is-active` / `aria-current` 下划线） |
| `.theme-icon-sun` / `.theme-icon-moon` | 主题切换图标的显隐（随 `data-theme` 与系统浅色切换） |
| `.site-header` / `.header-inner` / `.wordmark` / `.brand-mark` / `.site-nav` / `.header-tools` | 页头（共享页面使用，探索详情页独立布局可省略）：粘性 52px 高，品牌只保留 28px 图标（圆角深底、白色闪电 Z、右下角蓝点，内联 SVG `#icon-brand`），文字品牌名已移除 |
| `.site-main` / `.page-main` | 首页与内容页主区域（纵向 flex 撑满高度、上下内边距）；探索详情页模板可自行复用 `.ui-container.page-main` |
| `.site-footer` / `.footer-brand` / `.footer-tagline` / `.copyright` / `.back-to-top` | 页脚（共享页面使用，探索详情页独立布局可省略）：品牌、标语、等宽版权年份、回到顶部 |
| `.ui-container` / `.mono` / `.ui-kicker` / `.ui-label` / `.ui-icon*` / `.svg-sprite` / `.visually-hidden` / `.skip-link` | 工具类（位于 `utilities` 层） |
| `.hero` / `.hero-copy` / `.hero-aside` | Hero 网格、左栏文字区、右栏贡献卡 |
| `.hero-pattern` / `.hero-pattern--inverted` | 全宽 `ziangdotz` 背景纹理及反色层内的同款纹理 |
| `.hero-veil` | 径向雾化独立层（反色层内用 `--ink`） |
| `.hero-spotlight*` | Hero 文字区、全宽反色层与液态胶囊聚光（6 点拖尾 + 双半圆扫掠） |
| `.hero-line*` | 中英双语标题的共享排版（居中、同字号同字距、前缀等宽对齐） |
| `.contrib-*` | 首页 Hero 的 GitHub 贡献拼格、日贡献 tooltip、统计、图例与刷新按钮 / 状态提示 |
| `.content-section` / `.section-heading` / `.section-title` / `.section-index` / `.section-aside` / `.section-note` / `.section-more` | 首页区块外壳、编号标题、右侧说明与「查看全部」链接 |
| `.archive-*` | 根级归档页：工具栏、搜索/下拉、标签 chips、计数、空状态、文章单列行卡片、探索三列画廊与项目归档网格 |
| `.explore-*` | 首页探索区：横向手风琴（按 MiMo 产品矩阵比例，激活项 `flex: 4` 展开、其余 `flex: 1` 收起为带简洁浏览器/桌面工具线条插画的窄栏；展开时正文显示占满剩余高度的大模拟页面预览 `.explore-item__preview`） |
| `.post-item*` / `.post-list` | 首页文章卡片：单列，桌面文案左 / 封面右，≤480px 封面横幅在上 |
| `.project-*` | 首页项目列表：两列网格，每张卡片左文案 / 右开放式提交统计块（≤960px 单列，≤480px 卡片内上下堆叠） |
| `.project-spark*` | 项目面板里的 26 周提交波动图（基线 + 面积 + 折线 + 末点圆点） |
| `.article*` / `.article-toc` / `.prose` | 文章头、导语、元信息、目录、正文排版、页脚 |
| `.spec-table` | 规格表（鹈鹕自行车探索页使用；≤400px 单列） |
| `.notfound-*` | 404 布局：卡片、说明、按钮组、常用链接 |

## 维护与变更流程

设计系统是活文档，任何视觉或交互变更按以下流程同步：

### 修改已有视觉参数（颜色、字号、间距、圆角）

1. 先改 `assets/css/style.css` 的 `@layer tokens`（颜色保持单份 `light-dark()` 声明；不要新增第二套变量）。
2. 若影响文字 / 边框对比度，更新测试中的对比度契约与本文「对比度契约」数值表。
3. 检查依赖该 token 的组件与响应式覆盖是否需要同步调整。
4. 运行 `npm run build`、`npm test`，并用 `docs/quality.md` 的手动检查项复核深浅主题与窄屏。

### 新增或修改组件

1. 优先复用已有 `.ui-*` / `.archive-*` / 页面模式；确需新增时归入正确级联层（可复用控件放 `components`，页面结构放 `pages`）。
2. `components` 层只引用 token，不得出现 `#hex` 或 `rgb()`。
3. 确认键盘操作、`:focus-visible`、粗指针 `min-height: 44px`、`prefers-reduced-motion`、`forced-colors` 与无 JS 降级。
4. 在「组件清单」登记组件用途，必要时更新页面规范章节与回归测试。

### 修改页面模式 / 响应式 / 动效

1. 先描述问题与失败模式，再选择最小改动；不要把页面专属规则塞进 `components`。
2. 调整断点时同步更新「响应式断点」表与 `docs/quality.md` 的布局断言。
3. 任何新动画必须尊重 `prefers-reduced-motion` 并能被离屏 / 隐藏状态安全跳过。

### 变更检查清单

- [ ] 颜色来自 token，调色板仍只有一份 `light-dark()` 定义
- [ ] 字号 / 行高未绕过 token 阶梯，未在 `components` 写死颜色
- [ ] 对比度、触控目标、键盘焦点与语义结构未被削弱
- [ ] 响应式断点、无 JS 降级、减少动效与强制颜色模式已覆盖
- [ ] `docs/design-system.md`（含组件清单）与相关测试已同步
- [ ] `npm run build`、`npm test` 通过，桌面与 ≤480px 已人工复核
