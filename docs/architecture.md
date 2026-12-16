# 架构

## 一句话

零构建、零运行时依赖的静态站点：GitHub Pages 直接发布仓库根目录，部署时不运行任何生成步骤；
所有生成（首页卡片、sitemap、feed、元信息）都发生在本地提交之前，产物随仓库一起提交。

## 分层

```text
浏览器
  ├── HTML 页面（index / 404 / writing/*.html / explore/*.html）
  │     ├── 内联 <svg> sprite（每页需要的图标）
  │     ├── 内联主题引导脚本（首屏前应用主题，避免闪烁）
  │     └── <link> 到共享 CSS、字体与 site.js
  ├── assets/css/style.css   @layer tokens → base → components → pages → utilities → overrides
  ├── assets/js/site.js      三态主题、滚动高亮、年份（defer）
  └── 静态元文件              sitemap.xml / feed.xml / site.webmanifest / robots.txt

本地工具（不进入部署产物）
  ├── scripts/new.cjs        从模板创建文章
  ├── scripts/sync.cjs       根据 article-meta 重写派生区域
  ├── scripts/lib/articles.cjs
  └── tests/site.test.cjs    node:test，零依赖
```

## 派生内容的边界

每篇文章顶部有一段 `<!-- article-meta ... -->` 注释，是标题、摘要、日期、分类、标签、篇幅的唯一事实来源。
`npm run sync` 据此重写以下区域（均用 `<!-- sync:name:start/end -->` 标记）：

| 区域 | 位置 |
| --- | --- |
| `meta` | 每篇文章的 title / description / canonical / og / twitter / article:* |
| `jsonld` | 每篇文章的 `BlogPosting` 结构化数据 |
| `header` | 每篇文章的 kicker、h1、导语与元信息列表 |
| `toc` | 文章目录（≥3 个 h2 时生成） |
| `posts` | `index.html` 的 `.post-list` 卡片 |
| `explore` / `explore-preview` | `index.html` 的探索列表项与右侧预览卡片（来自 `explore-meta`） |
| — | `sitemap.xml`、`feed.xml` 整体生成 |

每个探索页顶部有一段 `<!-- explore-meta ... -->` 注释，`npm run sync` 据此生成首页探索列表项、预览卡片与探索页自身的 `meta` / `jsonld` / `header`。

文章正文里的每个 `<h2>` 会被补上由标题文本哈希得到的稳定 `id`，供目录与深链使用。

## 什么时候应该加构建

出现任一情况再考虑最小构建：

1. 文章超过二十篇，手写 HTML 的重复劳动明显；
2. 需要多语言；
3. `style.css` 超过约 1500 行且 `@layer` 已无法控制耦合。

详见 [`decisions/0001-no-build.md`](decisions/0001-no-build.md)。
