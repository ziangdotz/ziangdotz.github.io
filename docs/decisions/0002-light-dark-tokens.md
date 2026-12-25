# ADR 0002：单份 `light-dark()` 调色板

- 状态：已采纳
- 日期：2026-12-02
- 相关文档：[设计系统](../design-system.md) · [质量策略](../quality.md)

## 背景

深色模式常见的失败是「两套样式各写一遍」：颜色散落在规则里，改一次主色要全局搜索，深色版本永远落后。
另一种做法是写两份 `:root` 变量（浅色一份、`@media (prefers-color-scheme: dark)` 一份），同样会漂移。

## 决定

- 所有颜色 token 写成 `--name: light-dark(浅色, 深色)`，只有一份声明
- `:root { color-scheme: light dark }` 默认跟随系统；`[data-theme='light' | 'dark']` 只改写 `color-scheme`
- 主题切换为两态：点图标在浅色 ↔ 深色之间直接切换；Shift + 点击清除 `localStorage` 键，回到跟随系统
- 内联脚本在首屏前决定 `data-theme` 与 `theme-color`；无 JS 时仍跟随系统
- 对比度契约由测试用 WCAG 公式自动校验，不靠人工结论

## 后果

好处：

- 深色不需要维护第二份变量；组件规则只引用 `var(--*)`
- 无 JS 场景与首次绘制闪烁都得到处理
- 改色会立即触发对比度测试，而不是上线后才发现

代价：

- 需要 2024 年之后的浏览器引擎（`color-scheme` + `light-dark()` + `@layer`）
- 更旧的浏览器退化为白底黑字：可读，但失去主题切换与卡片层次
