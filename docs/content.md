# 内容维护

## 新增一篇文章

```bash
npm run new -- --slug my-post --title "文章标题" \
  --summary "一句话摘要" --category "工程取舍" \
  --tags "架构, 取舍" --minutes 6 --kicker "Engineering / notes"
```

只有 `--slug` 和 `--title` 必填；其余字段有默认值，可在生成后直接改文件顶部的 `article-meta` 注释。
`--slug` 必须是小写 kebab-case，目标文件已存在时会拒绝覆盖。

命令会：

1. 复制 `templates/article.html` 到 `writing/<slug>.html`；
2. 运行 `scripts/sync.cjs`，生成首页卡片、sitemap、feed 与页面元信息。

之后编辑正文（`<div class="prose">` 内），再运行一次 `npm run sync`。
提交前 `npm test` 会自动执行 `sync --check`，派生内容不一致会失败。

## 元数据契约

文章顶部的注释块是唯一事实来源：

```html
<!-- article-meta
title: 一套能撑住深浅色的设计变量
summary: 颜色、字号、行宽与圆角如何收敛到一层 token……
date: 2026-12-02
updated: 2026-12-07
category: 设计取舍
tags: 设计系统, 色彩
minutes: 7
kicker: Design / tokens
-->
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 页面 title、h1、卡片标题、feed 标题 |
| `summary` | 是 | meta description、og/twitter 描述、卡片摘要；建议 ≤160 字符 |
| `date` | 是 | `YYYY-MM-DD`，首页排序与 JSON-LD `datePublished` |
| `updated` | 否 | 缺省等于 `date`；有更新时改它，会显示在文章元信息与 sitemap |
| `category` | 是 | 卡片上的分类标签 |
| `tags` | 否 | 逗号分隔；显示为「标签」与 `article:tag` |
| `minutes` | 是 | 预计阅读分钟数 |
| `kicker` | 是 | 文章顶部英文眉题（纯拉丁文本，带 `lang="en"`） |

`npm run sync` 负责的派生区域（用 `<!-- sync:name:start/end -->` 标记，不要手改区间内部）：

- 文章：`meta`、`jsonld`、`header`、`toc`
- 探索：`meta`、`jsonld`、`header`
- 首页：`posts`、`explore`、`explore-preview`
- 整文件：`sitemap.xml`、`feed.xml`

文章正文的 `<h2>` 会自动获得 `id="h-<8位哈希>"`，目录链接指向它们。

首页 `index.html` 在 `<!-- sync:posts:start/end -->` 之外有实质改动时，把
`scripts/lib/articles.cjs` 里的 `SITE_UPDATED` 改成当天日期并运行 `npm run sync`，
`sitemap.xml` 与 `feed.xml` 的更新时间会随之更新。

## 修改文章区块、项目或探索

首页区块顺序为 **文章 → 项目 → 探索**，顶部导航与 `data-section` 保持同一顺序。

- **文章**：首页 `.post-list` 由 `npm run sync` 生成，不要手改；写作计划编辑 `.writing-next` 段落
- **项目**：编辑 `index.html` 的 `#projects` 区块（`project-card` 与 `project-spec`）
- **探索**：左侧 `.explore-list` 与右侧预览 `.explore-preview` 由 `npm run sync` 从 `explore/*.html` 顶部的 `explore-meta` 生成，不要手改；在 `explore/` 下新增页面（可复制 `templates/explore.html`）后运行 `npm run sync`
- **Hero 侧栏**：`.hero-aside` 是探索的一句话摘要，改动探索时同步更新，避免与 `#explore` 逐字重复

## 探索页元数据

每个 `explore/<slug>.html` 顶部有一段 `<!-- explore-meta ... -->` 注释：

```html
<!-- explore-meta
title: 中文与拉丁字体混排
summary: 一句话摘要，会出现在首页探索条目、预览与 meta description 中。
date: 2026-12-14
updated: 2026-12-16
kicker: Explore / typography
tag: 排版
-->
```

`npm run sync` 会据此生成首页探索列表项、预览卡片、该页的 `meta` / `jsonld` / `header` 以及 `sitemap.xml` 条目。
`updated` 缺省等于 `date`；`tag` 可选，显示在左侧条目上。
预览卡片里的「进入探索页面」链接指向完整页面；没有 JS 时左侧条目本身就是普通链接，可直接进入对应页面。

## 共享布局

`<header>`、`<footer>`、内联图标 sprite、主题引导脚本在各页重复。
测试会归一化后逐字比对页头页脚与引导脚本，修改时请同步全部页面（`templates/article.html` 也要一起改）。

## 新增项目详情页（规划中）

如需独立项目页，放在 `projects/<slug>.html`，从 `templates/article.html` 复制骨架并去掉 `article-meta` 注释，
再在 `index.html` 项目卡片里链接过去；`sitemap.xml` 由 sync 生成，目前包含首页、文章与探索页，需要时在
`scripts/sync.cjs` 的 sitemap 部分追加固定条目。
