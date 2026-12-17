---
# 文章标题（本行是 front matter 注释，不会渲染到页面；title 必须与目录名一致）
title: 文章标题
summary: 一句话摘要，会出现在首页卡片、meta description、og 与 feed 中。
date: 2026-01-01
updated: 2026-01-01
category: 分类
tags: 标签一, 标签二
minutes: 5
kicker: Category / topic
cover: 16:9
---

正文从这里开始。页面本身由 `npm run build` 渲染到同目录的 `index.html`，不要手改那个文件——下次构建会覆盖它。插图放在同目录的 `img/` 下，用相对路径引用，例如 `![插图](img/example.png)`。

支持这些 Markdown 语法：

## 二级标题

段落可以直接写，**粗体**、*斜体*、`行内代码` 与 [链接](https://example.com) 都支持。

- 无序列表
- 第二项
  - 缩进两级就是嵌套

1. 有序列表
2. 第二项

> 引用一段话。

```js
// 代码块，语言名会变成 class="language-js"
const answer = 42;
```

| 列 A | 列 B |
| --- | --- |
| 1 | 2 |

---

一级标题 `#` 会被渲染成 `h2`，以便与文章 h1 保持层级；其余 `##` 到 `######` 按原级数输出，并自动获得目录锚点。
