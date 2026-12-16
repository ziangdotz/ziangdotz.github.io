# 质量与检查

所有检查都在 `tests/site.test.cjs` 中，用 `node:test` 写成，零依赖。
本地运行 `npm test`，CI 在 Node 20 / 22 矩阵上运行 `npm run check:sync` 与 `npm test`。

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
- `feed.xml` 与每篇文章的 `article-meta` 一致
- 探索页与 `explore-meta` 一致，首页探索列表项与预览卡片一一对应
- `scripts/sync.cjs --check`：首页卡片、探索列表与预览、sitemap、feed、页面元信息与元数据一致

### 布局与结构漂移

- 每页一个 `h1`、`id` 唯一、`lang="zh-CN"`
- 导航 `data-section` 与区块 `id` 对应，恰好一个 `aria-current="location"`
- 所有页面的 `<header>` / `<footer>` 归一化后逐字一致
- 主题引导脚本各页逐字一致，且在样式表之前执行；`site.js` 带 `defer`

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
| `generated content matches the article metadata` | 运行 `npm run sync` 并提交 |
| `article front matter and feed agree` | 检查文章顶部 `article-meta` 注释是否完整 |
| `color tokens meet the documented contrast contract` | 调整 token 颜色，不要放宽阈值；同步更新 `docs/design-system.md` 的数值表 |
| `cascade layers ...` / `component layer never hardcodes colors` | 把规则放回正确的 `@layer`，颜色改用 `var(--*)` |
| `404.html only uses root-absolute ...` | 把相对路径改为 `/` 开头 |
| `the font subset covers ...` | 按 `docs/operations.md` 重新生成字体子集 |
