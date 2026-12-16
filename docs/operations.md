# 运维手册

## 部署

GitHub Pages 直接从 `main` 分支根目录发布（`.nojekyll` 关闭 Jekyll 处理）。

1. 改动提交并推送到 `main`（推荐走 PR 让 CI 跑 Node 20/22 两套测试）
2. **Settings → Pages → Deploy from a branch → main / (root)**
3. 等待构建完成后访问 <https://ziangdotz.github.io>

发布后快速自检：

- `/` 首页与 `/writing/<slug>.html` 正常
- `/this/path/does-not-exist` 返回 404 且**样式完整**（验证 404 页根绝对路径）
- `/feed.xml`、`/sitemap.xml`、`/favicon.ico` 返回 200

## 缓存

GitHub Pages 对静态文件设置较短的默认缓存。CSS / JS / 字体引用目前没有内容哈希，
改版后用户可能需要强制刷新。若日后需要长期缓存，可在 `sync` 或 HTML 中给 `style.css` / `site.js`
加 `?v=<hash>` 查询串（部署仍是纯静态）。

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
- 唯一存储键：`localStorage['site-theme']`，值为 `light` / `dark` / `system`；选回「跟随系统」时删除该键
- 仓库内不应提交 `.env` 或任何个人数据；`.gitignore` 已排除 `.env*`、`.tmp-art/` 等
