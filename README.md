# ziangdotz.github.io

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea44f?logo=github)](https://ziangdotz.github.io)

> 个人主页与知识空间，托管在 GitHub Pages 上的纯静态站点。

🔗 <https://ziangdotz.github.io>

## 特点

- 原生 HTML / CSS / JavaScript，没有框架、打包和构建步骤
- 一个样式表、一个脚本，直接修改即可生效
- 支持跟随系统的浅色 / 深色主题，并记住手动选择
- 一份调色板：每个颜色都写成 `light-dark()`，由 `color-scheme` 决定用哪一边，没有第二份深色变量
- 无第三方运行时依赖，GitHub Pages 直接发布仓库根目录
- 字体只保留拉丁子集（约 72 KB），中文走系统字体

## 目录结构

```text
.
├── index.html                  # 首页：概览 / 项目 / 文章 / 近况
├── 404.html                    # 404 页面
├── writing/
│   ├── no-build-personal-site.html
│   └── design-tokens.html
├── assets/
│   ├── css/style.css           # 全站样式（token + 组件 + 页面）
│   ├── js/site.js              # 主题、导航高亮与年份
│   ├── fonts/                  # Inter 拉丁子集及许可证
│   └── img/                    # 图标、社交预览图
├── tests/
│   └── site.test.cjs           # 链接、元信息、布局一致性与预算检查
├── .github/workflows/ci.yml    # 推送与 PR 时运行同一套检查
├── site.webmanifest            # 可安装的站点清单
├── robots.txt
├── sitemap.xml
└── .nojekyll
```

## 本地预览

站点是纯静态文件。启动任意静态服务器即可，不要直接双击 HTML 打开：

```bash
python -m http.server 8000
# 或
npx serve .
```

然后访问 <http://localhost:8000>。

## 修改内容

- **首页内容**：编辑 `index.html` 中 `#projects`、`#writing`、`#now` 三个区块
- **文章**：在 `writing/` 下新增 HTML，并在 `index.html` 的 `.post-list` 与 `sitemap.xml` 中登记
- **样式**：编辑 `assets/css/style.css`，颜色、字号、行宽集中在文件顶部的 `:root`
- **交互**：编辑 `assets/js/site.js`
- **导航**：顶部导航与页面区块通过 `data-section` 和对应的 `id` 关联

新增内容时请使用真实链接，并保持页脚年份、`sitemap.xml` 与 `site.webmanifest` 同步。

## 设计约定

| 项目 | 约定 |
| --- | --- |
| 颜色 | 只使用 `--bg` / `--surface` / `--ink` / `--border` / `--accent` 系列变量，取值一律写成 `light-dark(浅色, 深色)` |
| 字号 | 只用 `--fs-*` 阶梯（11 / 12 / 13 / 15 / 17 / 20 / 24 / clamp 标题） |
| 行宽 | 正文 `max-width: var(--measure)`（约 34 个汉字） |
| 等宽字体 | 仅用于纯拉丁文本，中文请使用 `.ui-label` 而非 `.ui-kicker` |
| 对比度 | 正文 ≥ 7:1，次要文字 ≥ 4.5:1，边框 1.3–1.6:1 |
| 触控目标 | 粗指针设备下链接与按钮 ≥ 44px |

## 主题

`<html>` 上的 `data-theme` 只有一个作用：改写 `color-scheme`。颜色本身只有一份，
`light-dark()` 按当前 `color-scheme` 取值，所以深色模式没有第二套变量要跟着改。

- 没有 `data-theme` 时跟随系统；内联脚本会在首次绘制前把它解析成 `light` 或 `dark`，顺便定下 `theme-color`
- 手动切换后写入 `localStorage`，下次访问由同一个内联脚本在首次绘制前应用，不闪白
- `assets/js/site.js` 用 `defer` 加载，只负责按钮、导航高亮与年份；关掉 JS 时 CSS 的 `color-scheme: light dark` 仍然能跟随系统

新增页面时，`<head>` 里的 `data-theme-bootstrap` 脚本必须原样复制——测试会逐字比对。

## 字体

`assets/fonts/InterVariable.woff2` 只保留拉丁字母、常用标点与箭头（约 500 个码位），中文由系统字体渲染，
`unicode-range` 与子集范围一致。修改文案后如果用到子集之外的拉丁字符，测试会报出来。

重新生成子集前，先取回完整字体（仓库历史里有，或从 [Inter 上游](https://github.com/rsms/inter)下载）：

```bash
git show 05cae8d:assets/fonts/InterVariable.woff2 > InterVariable.full.woff2
pip install fonttools brotli
pyftsubset InterVariable.full.woff2 \
  --output-file=assets/fonts/InterVariable.woff2 \
  --flavor=woff2 --name-IDs='*' \
  --layout-features='kern,liga,clig,calt,ccmp,locl,mark,mkmk,tnum,case' \
  --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+2264-2265,U+FEFF,U+FFFD"
```

保留 `opsz` / `wght` 两个可变轴；丢弃 `ss*` / `cv*` 风格集是为了体积，站点没有用到。

## 检查

只需要 Node.js 20 或更高版本，没有依赖需要安装：

```bash
npm test
```

测试覆盖：

- 所有页面里的本地链接、样式、脚本、字体与图片是否存在
- 锚点目标是否真实存在、`id` 是否唯一、是否只有一个 `h1`
- 标题与描述长度、`viewport`、结构化数据是否合法
- `<use href="#icon-*">` 与 `<symbol>` 是否一一对应（避免图标静默失效）
- 导航标签与页面区块 `id` 是否对应
- 所有页面的 `<header>` / `<footer>` 结构是否一致（防止某页的导航或页脚悄悄漂移）
- 每页是否都有内联主题引导、是否在样式表之前执行、`site.js` 是否带 `defer`
- 每个可索引页面是否带齐 `og:*` / `twitter:*` 分享元信息与 canonical
- 调色板是否只用 `light-dark()`，没有第二名深色变量
- 字体是否在 80 KB 预算内、`unicode-range` 是否覆盖页面实际用到的拉丁字符
- CSS 中的 `url()` 是否指向真实文件
- `sitemap.xml` 是否只包含真实且可索引的页面
- 社交预览图、`site.webmanifest` 与图标是否存在
- 字号是否绕过 `--fs-*` 阶梯
- 粗指针设备下是否有触控目标规则

页面列表是从文件系统里扫出来的，新增文章自动纳入检查，不需要改测试。

GitHub Actions 在推送和 PR 时运行同一命令。

## 浏览器基线

需要 2024 年之后的引擎（`color-scheme` + `light-dark()`）。更旧的浏览器会退化成
白底黑字：仍然可读，只是失去主题切换与卡片层次。

## 部署

1. 提交并推送改动到 `main`；
2. 在仓库 **Settings → Pages** 中选择 **Deploy from a branch**；
3. 分支选 `main`，目录选 `/ (root)`；
4. 等待构建完成后访问 <https://ziangdotz.github.io>。

仓库根目录的 `.nojekyll` 会让 GitHub Pages 原样发布静态文件。
