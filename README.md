# ziangdotz.github.io

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-online-2ea44f?logo=github)](https://ziangdotz.github.io)

> 个人主页与知识空间，托管在 GitHub Pages 上的纯静态站点。

🔗 <https://ziangdotz.github.io>

## 特点

- 原生 HTML / CSS / JavaScript，没有框架、打包和构建步骤
- 一个样式表、一个脚本，直接修改即可生效
- 支持跟随系统的浅色 / 深色主题，并记住手动选择
- 设计变量集中在 `:root`，深浅两套主题共享同一套结构
- 无第三方运行时依赖，GitHub Pages 直接发布仓库根目录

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
│   ├── fonts/                  # Inter 字体及许可证
│   └── img/                    # 图标、社交预览图
├── tests/
│   └── site.test.cjs           # 链接、元信息、图标与清单检查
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
| 颜色 | 只使用 `--bg` / `--surface` / `--ink` / `--border` / `--accent` 系列变量 |
| 字号 | 只用 `--fs-*` 阶梯（11 / 12 / 13 / 15 / 17 / 20 / 24 / clamp 标题） |
| 行宽 | 正文 `max-width: var(--measure)`（约 34 个汉字） |
| 等宽字体 | 仅用于纯拉丁文本，中文请使用 `.ui-label` 而非 `.ui-kicker` |
| 对比度 | 正文 ≥ 7:1，次要文字 ≥ 4.5:1，边框 1.3–1.6:1 |
| 触控目标 | 粗指针设备下链接与按钮 ≥ 44px |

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
- CSS 中的 `url()` 是否指向真实文件
- `sitemap.xml` 是否只包含真实且可索引的页面
- 社交预览图、`site.webmanifest` 与图标是否存在
- 字号是否绕过 `--fs-*` 阶梯
- 粗指针设备下是否有触控目标规则

GitHub Actions 在推送和 PR 时运行同一命令。

## 部署

1. 提交并推送改动到 `main`；
2. 在仓库 **Settings → Pages** 中选择 **Deploy from a branch**；
3. 分支选 `main`，目录选 `/ (root)`；
4. 等待构建完成后访问 <https://ziangdotz.github.io>。

仓库根目录的 `.nojekyll` 会让 GitHub Pages 原样发布静态文件。
