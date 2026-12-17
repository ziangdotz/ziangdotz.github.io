# 运维手册

## 写文章的完整流程

**只写 Markdown，推上去就已经渲染好了。**

```bash
# 1. 新建（可选；也可以手动建目录）
npm run new -- --title "文章标题" --summary "摘要" --category "分类" \
  --tags "标签" --minutes 6 --kicker "Notes / topic"

# 2. 编辑正文
#    pages/notes&writing/文章标题/正文.md

# 3. 提交并推送
git add pages
git commit -m "post: 文章标题"
git push
```

推送后 GitHub Actions 会：

1. `npm run build` —— 运行 `scripts/sync.cjs`，把 `正文.md` 渲染成 HTML，套上共享页头页脚，
   生成首页卡片、`sitemap.xml`、`feed.xml`，并把可发布文件收集到 `_site/`；
2. `npm test` —— 84 项检查（`node:test`），任何一项失败都不会发布；
3. 把 `_site/` 作为 Pages artifact 上传并部署。

本地想先看效果就 `npm run build && npm run serve`，然后访问 `_site/` 里的页面
（或直接 `npm run sync` 后在仓库根目录起服务）。

## 哪些文件是产物，不要提交

`npm run build` 会生成这些文件，它们已加入 `.gitignore`：

| 产物 | 来源 |
| --- | --- |
| `pages/**/index.html` | `正文.md` / `page.html` 渲染结果 |
| `sitemap.xml`、`feed.xml` | 全部内容元数据 |
| `writing/*.html`、`explore/*.html` | 旧地址跳转存根 |
| `_site/` | 部署用的完整产物目录 |

**首页 `index.html` 不是产物**：它是手写源文件，只有 `<!-- sync:... -->` 区间由生成器维护。

所以仓库里只有源文件，Pages 上永远是最新渲染结果——不存在「改了 md 忘了跑 sync」这种状态。

## 部署

GitHub Pages 通过 Actions 发布（`.github/workflows/deploy.yml`）。

1. **Settings → Pages → Source → GitHub Actions**
2. 推送 `main` 即触发构建与部署
3. 等待 Actions 跑完，访问 <https://ziangdotz.github.io>

发布后快速自检：

- `/` 首页与 `/pages/notes&writing/<标题>/` 正常
- `/writing/<旧 slug>.html` 会跳转到新地址（旧链接不 404）
- `/this/path/does-not-exist` 返回 404 且**样式完整**（验证 404 页根绝对路径）
- `/feed.xml`、`/sitemap.xml`、`/favicon.ico` 返回 200

## 缓存

GitHub Pages 对静态文件设置较短的默认缓存。CSS / JS / 字体引用目前没有内容哈希，
改版后用户可能需要强制刷新。若日后需要长期缓存，可在 `sync` 或 HTML 中给 `style.css` / `site.js`
加 `?v=<hash>` 查询串（部署仍是纯静态）。

## GitHub 贡献快照

首页 Hero 右侧的贡献拼格不请求 GitHub：数据来自仓库里提交的 `assets/data/contributions.json`，
`npm run sync` 据此渲染 `index.html` 的 `sync:contributions` 区域。刷新步骤：

```bash
npm run contributions            # 直接抓取 github.com/users/ziangdotz/contributions
npm run sync                     # 重新生成首页卡片
```

抓取失败（网络、代理或 GitHub 改了页面结构）时，把
<https://github.com/users/ziangdotz/contributions> 另存为 HTML，再离线解析：

```bash
node scripts/contributions.cjs --file .tmp-art/contributions.html
npm run sync
```

需要代理时设置 `HTTPS_PROXY=http://127.0.0.1:7890`（脚本会走 CONNECT 隧道）。
脚本会校验日历单元格的数量与总和，和 GitHub 页面上的「N contributions」不一致就直接报错，
不会写出一份悄悄变空的快照。提交 `assets/data/contributions.json` 后，下一次部署的 `npm run build`
会据此重渲染首页；`npm run check:sync` 可在本地确认生成器幂等、没有漂移（不写文件、不需要网络）。

## 字体子集重建

`assets/fonts/InterVariable.woff2` 只保留拉丁字母、常用标点与箭头，中文走系统字体栈。

先在临时目录取回完整字体。完整字体在上游提交 `05cae8d` 中（用
`git log --all --oneline -- assets/fonts/InterVariable.woff2` 确认当前哈希；
如果历史被改写，从 [Inter 上游](https://github.com/rsms/inter/releases) 下载）：

```bash
mkdir -p .tmp-art
# 二进制安全：用 git cat-file 直接输出字节，不要用 PowerShell 的管道或文本重定向
git cat-file blob 05cae8d:assets/fonts/InterVariable.woff2 > .tmp-art/InterVariable.full.woff2
```

PowerShell 下改用 `cmd /c` 让重定向按字节处理：

```powershell
New-Item -ItemType Directory -Force .tmp-art | Out-Null
cmd /c "git cat-file blob 05cae8d:assets/fonts/InterVariable.woff2 > .tmp-art\InterVariable.full.woff2"
```

```bash
pip install fonttools brotli
pyftsubset .tmp-art/InterVariable.full.woff2 \
  --output-file=assets/fonts/InterVariable.woff2 \
  --flavor=woff2 --name-IDs='*' \
  --layout-features='kern,liga,clig,calt,ccmp,locl,mark,mkmk,tnum,case' \
  --unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+2264-2265,U+FEFF,U+FFFD"
```

保留 `opsz` / `wght` 两个可变轴；丢弃 `ss*` / `cv*` 风格集是为了体积。
如果页面新用到的拉丁字符不在 `unicode-range` 内，测试会直接报出码位，把它加进 `--unicodes` 与
`style.css` 的 `unicode-range` 即可。

`.tmp-art/` 已在 `.gitignore` 中排除。

## 图标与预览图

- `favicon.ico` 由 `favicon-16.png` 与 `favicon-32.png` 打包而成（PNG-in-ICO）
- 其他图标在 `assets/img/`：`favicon-16/32.png`、`apple-touch-icon.png`、`icon-192/512.png`、`icon-maskable-512.png`、`og-image.png`（1200×630）
- `site.webmanifest` 引用的图标必须真实存在（测试校验）

## 404 排查

`404.html` 在 GitHub Pages 上会针对**任意路径**返回，因此：

- 所有 `href` / `src` 必须根绝对（`/assets/...`、`/#writing`、`/`），测试会强制检查
- 不要添加相对路径；如需新增链接，写 `/` 开头

## 隐私与数据

- 无第三方脚本、字体、统计或 Cookie；测试检查运行时资源只指向本站或 GitHub 主页链接
- 唯一存储键：`localStorage['site-theme']`，值为 `light` / `dark`；Shift + 点击主题按钮删除该键，回到跟随系统
- 仓库内不应提交 `.env` 或任何个人数据；`.gitignore` 已排除 `.env*`、`.tmp-art/` 等
