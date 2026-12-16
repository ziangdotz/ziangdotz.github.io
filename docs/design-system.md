# 设计系统

## 级联层

`assets/css/style.css` 顶部声明一次顺序：

```css
@layer tokens, base, components, pages, utilities, overrides;
```

| 层 | 内容 |
| --- | --- |
| `tokens` | `:root` 变量与 `[data-theme]` 的 `color-scheme` 重定向 |
| `base` | 重置、排版默认值、焦点样式、`::selection` |
| `components` | 按钮、卡片、徽标、时间线、页头、页脚；**不得写死颜色** |
| `pages` | hero、区块标题、项目、文章、探索、404 |
| `utilities` | `.ui-container`、`.mono`、`.ui-kicker`、`.ui-label`、`.ui-icon`、`.visually-hidden`、`.skip-link` |
| `overrides` | 响应式断点、触控目标、减少动效、强制颜色模式 |

## 调色板

每个颜色只写一次，写成 `light-dark(浅色, 深色)`：

| Token | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#ffffff` | `#0f0f0f` | 页面底色 |
| `--surface` | `#ffffff` | `#1b1b1b` | 卡片 |
| `--surface-2` | `#f6f6f3` | `#232322` | 次级填充、代码块、悬停 |
| `--border` | `#d9d9d3` | `#35352f` | 常规描边 |
| `--border-strong` | `#b5b5ae` | `#56564e` | 悬停描边 |
| `--ink` | `#101010` | `#f1f1ef` | 主文字 |
| `--ink-2` | `#4d4d48` | `#b7b7b3` | 次要文字 |
| `--ink-3` | `#6a6a64` | `#94948f` | 元信息 |
| `--accent` | `#1f66bd` | `#6aa9f0` | 主色 |
| `--accent-hover` | `#164e94` | `#96c3f6` | 悬停 |
| `--accent-contrast` | `#ffffff` | `#0f0f0f` | 主色上的文字 |
| `--accent-soft` | `#e9f1fb` | `#17283c` | 徽标浅底 |

### 对比度契约

由 `tests/site.test.cjs` 中的「color tokens meet the documented contrast contract」自动校验，改色会立即报错：

| 组合 | 要求 | 当前值（浅 / 深） |
| --- | --- | --- |
| `--ink` / `--bg` | ≥ 7:1 | 19.03 / 16.95 |
| `--ink-2` / `--bg`、`--surface`、`--surface-2` | ≥ 4.5:1 | 最低 7.85 / 7.82 |
| `--ink-3` / `--bg`、`--surface`、`--surface-2` | ≥ 4.5:1 | 最低 5.03 / 5.16 |
| `--accent` / `--bg` | ≥ 4.5:1 | 5.69 / 7.80 |
| `--accent-hover` / `--accent-soft` | ≥ 4.5:1 | 7.23 / 8.14 |
| `--border` / `--bg` | 1.3–1.6:1 | 1.42 / 1.55 |

## 字号、行高、行宽

字号阶梯（测试禁止绕过 `--fs-*` 的字面量）：

| Token | 值 | 用途 |
| --- | --- | --- |
| `--fs-2xs` / `--fs-xs` | 12px | 元信息、kicker、标签 |
| `--fs-sm` | 13px | 辅助说明、按钮 |
| `--fs-base` | 15px | 中文正文 |
| `--fs-lg` | 17px | 导语、卡片标题 |
| `--fs-xl` | 20px | 项目/焦点卡片标题 |
| `--fs-2xl` | 24px | 区块标题、正文 h2 |
| `--fs-display` | `clamp(30px, 4.2vw, 44px)` | 首页 h1、404 h1 |

行高同样走 token（测试禁止字面量）：`--lh-tight` 1.2、`--lh-control` 1.3、`--lh-label` 1.4、`--lh-snug` 1.5、`--lh-lede` 1.65、`--lh-relaxed` 1.7、`--lh-base` 1.75。

行宽：文章与探索二级页面的正文与首页保持同一容器宽度（`.ui-container`，1200px）；首页卡片内的摘要段落仍用 `max-width: var(--measure)`（34em，约 34 个汉字）限制行长。

## 主题

`<html>` 上的 `data-theme` 只有两个可能值 `light` / `dark`，或者不存在（跟随系统）。
它只改写 `color-scheme`，颜色本身由 `light-dark()` 解析。

- 三态循环：跟随系统 → 浅色 → 深色；写入 `localStorage['site-theme']`，跟随系统时删除该键
- 内联脚本 `data-theme-bootstrap` 在首次绘制前执行，各页逐字一致（测试比对）
- 关掉 JS 时 `color-scheme: light dark` 仍然跟随系统

## 组件清单

| 前缀 | 组件 |
| --- | --- |
| `.ui-button*` | 主按钮、次按钮（粗指针 ≥44px） |
| `.ui-icon-button` | 主题切换按钮 |
| `.ui-text-link*` | 文字链接 |
| `.ui-card*` | 卡片、卡片头、卡片脚 |
| `.ui-badge*` / `.ui-chips` / `.ui-chip` | 状态徽标、技术标签 |
| `.ui-definitions*` | 定义列表（规格、元信息） |
| `.ui-timeline*` | 时间线（可复用） |
| `.ui-tabs` | 顶部导航标签 |
| `.explore-*` | 首页探索列表项与右侧预览面板 |
| `.article*` / `.article-toc` / `.prose` | 文章头、目录、正文排版 |
| `.spec-table` | 规格表 |
| `.notfound-*` | 404 布局 |
