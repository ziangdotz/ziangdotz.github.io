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
- 首页：`posts`
- 整文件：`sitemap.xml`、`feed.xml`

文章正文的 `<h2>` 会自动获得 `id="h-<8位哈希>"`，目录链接指向它们。

首页 `index.html` 在 `<!-- sync:posts:start/end -->` 之外有实质改动时，把
`scripts/lib/articles.cjs` 里的 `SITE_UPDATED` 改成当天日期并运行 `npm run sync`，
`sitemap.xml` 与 `feed.xml` 的更新时间会随之更新。

## 修改文章区块、项目或近况

首页区块顺序为 **文章 → 项目 → 近况**，顶部导航与 `data-section` 保持同一顺序。

- **文章**：首页 `.post-list` 由 `npm run sync` 生成，不要手改；写作计划编辑 `.writing-next` 段落
- **项目**：编辑 `index.html` 的 `#projects` 区块（`project-card` 与 `project-spec`）
- **近况**：编辑 `index.html` 的 `#now` 区块；「最近在做」卡片是唯一的下一步，开发记录只保留已完成项，完成数 `04 done` 与列表项数量保持一致
- **Hero 侧栏**：`.hero-aside` 是近况的一句话摘要，改动近况时同步更新，避免与 `#now` 逐字重复

## 共享布局

`<header>`、`<footer>`、内联图标 sprite、主题引导脚本在各页重复。
测试会归一化后逐字比对页头页脚与引导脚本，修改时请同步全部页面（`templates/article.html` 也要一起改）。

## 新增项目详情页（规划中）

如需独立项目页，放在 `projects/<slug>.html`，从 `templates/article.html` 复制骨架并去掉 `article-meta` 注释，
再在 `index.html` 项目卡片里链接过去；`sitemap.xml` 由 sync 生成，目前只包含首页与文章，需要时在
`scripts/sync.cjs` 的 sitemap 部分追加固定条目。
