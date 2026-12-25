# 运维手册

> 文档类型：Runbook + Reference · 读者：站点维护者 / 运维 · 状态：生效中
>
> 事实来源：`.github/workflows/`、`scripts/`、`package.json`、`docs/security.md`、GitHub Pages 配置

本手册覆盖站点的日常发布、回滚、定时数据刷新、本地预览、缓存、字体与图标维护、404 排查、发布后自检与故障处理。所有操作默认在仓库根目录执行；示例命令保持单行以兼容 PowerShell、Bash 与 CI。刷新接口与静态部署的取舍见 [ADR 0005](decisions/0005-local-refresh-service.md)。

## 目录

1. [运行环境与拓扑](#1-运行环境与拓扑)
2. [发布流程](#2-发布流程)
3. [本地预览](#3-本地预览)
4. [源文件、生成物与发布边界](#4-源文件生成物与发布边界)
5. [发布后自检与健康检查](#5-发布后自检与健康检查)
6. [GitHub 数据快照与刷新](#6-github-数据快照与刷新)
7. [回滚与恢复](#7-回滚与恢复)
8. [缓存](#8-缓存)
9. [字体子集重建](#9-字体子集重建)
10. [图标与预览图维护](#10-图标与预览图维护)
11. [404 与路由排查](#11-404-与路由排查)
12. [隐私与数据](#12-隐私与数据)
13. [例行维护清单](#13-例行维护清单)

## 1. 运行环境与拓扑

| 环境 | 说明 |
| --- | --- |
| 本地开发 | Node.js ≥20，无 npm 依赖；`npm run serve` 只监听 `127.0.0.1`（默认 8000），可读仓库根或 `_site/` |
| CI（GitHub Actions） | `ci.yml`：push `main` / PR，Node 20 / 22 矩阵执行 `npm run build` + `npm test` + `npm run check:sync` |
| 生产（GitHub Pages） | `deploy.yml`：push `main`、每 6 小时定时、手动触发；每次部署先刷新快照，构建后上传 `_site/` 并部署 |
| 外部数据源 | `github.com/users/ziangdotz/contributions` 与 `api.github.com/users/ziangdotz/repos`，仅抓取脚本在本地 / 定时任务访问 |

生产环境没有自建后端、数据库或自定义 Secrets；`POST /__refresh` 仅存在于本地 `scripts/serve.cjs`。

## 2. 发布流程

### 2.1 常规内容 / 代码发布

```bash
# 1. 本地构建与验证
npm run build
npm test
npm run check:sync   # 改过生成逻辑 / 内容后
git diff --check

# 2. 如变更面向访客或改变流程，先更新 CHANGELOG.md 的 Unreleased 段。
# 3. 只提交源文件（不要提交生成物）
git add <changed source files>
git commit -m "<type>(<scope>): <summary>"
git push
```

推送 `main`、手动运行 `Deploy` 或每 6 小时定时任务触发后，GitHub Actions 会依次执行：

1. 刷新快照 — 运行 `npm run contributions` 与 `npm run repos`（失败仅输出 `::warning` 并回退到已提交快照；`repos` 步骤注入只读 `GITHUB_TOKEN` 以提升 API 配额），再 `npm run sync` 渲染首页快照区间；
2. `npm run build` — 运行 `scripts/sync.cjs` 渲染文章 / 探索页、首页卡片、三个归档页、`sitemap.xml`、`feed.xml`，并按白名单收集 `_site/`；
3. `npm test` — 全部自动化检查（`node:test`，矩阵见 [`quality.md`](quality.md)），任何一项失败都不会发布；
4. `npm run check:sync` — 重新计算并比对生成物，确认生成器幂等；
5. 上传 `_site/` 为 Pages artifact 并部署。

PR 分支由 `ci.yml` 在 Node 20 / 22 上验证，不触发部署。

### 2.2 首次启用 / Pages 设置

1. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**；
2. 推送 `main` 或在 Actions 中运行 `Deploy`（`workflow_dispatch`）；
3. 等待工作流完成，访问 <https://ziangdotz.github.io>。

`workflow_dispatch` 按普通推送流程执行（不刷新快照）；需要立即刷新快照时在本地运行抓取并提交，或等待下一次定时任务。建议在仓库 Settings 中启用 Private vulnerability reporting，并为 `main` 配置要求 CI 通过的分支保护；Dependabot 的 Actions 更新 PR 同样要求 CI 与 [CODEOWNERS](../.github/CODEOWNERS) 评审。

### 2.3 只写内容的工作流

**只写 Markdown，推上去就已经渲染好了。**

```bash
# 1. 新建（可选；也可以手动建目录）
npm run new -- --title "文章标题" --summary "摘要" --category "分类" --tags "标签" --minutes 6 --kicker "Notes / topic"

# 2. 编辑正文
#    pages/notes&writing/文章标题/正文.md

# 3. 提交并推送
git add pages
git commit -m "post: 文章标题"
git push
```

完整内容契约见 [`content.md`](content.md)。

## 3. 本地预览

```bash
npm run build        # 生成页面与 _site/
npm run serve        # http://127.0.0.1:8000/
```

- <http://127.0.0.1:8000/> 读取仓库根（源首页 + 渲染后的 `pages/**/index.html`）；
- <http://127.0.0.1:8000/_site/> 读取发布产物；
- 端口可用 `--port 8001` 或环境变量 `PORT=8001` 修改；
- 服务只监听 `127.0.0.1`；不要直接双击 HTML 文件（根绝对路径与主题脚本需要 HTTP 环境）。

`scripts/serve.cjs` 是零依赖本地服务（替代 `python -m http.server`），额外提供受保护的 `POST /__refresh`（见第 6 节）。

## 4. 源文件、生成物与发布边界

| 产物 | 来源 | 是否提交 |
| --- | --- | --- |
| `pages/**/index.html` | `正文.md` / `page.html` 渲染结果 | **否**（gitignore） |
| `writing.html`、`explore.html`、`projects.html` | 三个根级归档页，由 `sync` 生成 | **否** |
| `sitemap.xml`、`feed.xml` | 全部内容元数据 | **否** |
| `_site/` | 部署用完整产物目录 | **否** |
| `index.html` | 手写首页源文件，仅 `<!-- sync:... -->` 区间由生成器维护 | 是 |
| `assets/data/*.json` | 确定性快照（可由 `contributions` / `repos` 刷新） | 是 |

**规则**：任何生成物都不要手改；改源文件后重新 `npm run sync` 或 `npm run build`。仓库只保存源文件，Pages 上始终是最新渲染结果。发布白名单与过滤规则见 [`architecture.md`](architecture.md) 第 4.3 节与 [`standards/repository.md`](standards/repository.md)。

## 5. 发布后自检与健康检查

部署完成后至少确认：

- `/` 首页与 `/pages/notes&writing/<标题>/` 正常渲染，CSS / JS / 字体无 404；
- `/writing.html`、`/explore.html`、`/projects.html` 返回 200，条目完整，首页「查看全部」链接落到对应归档页；
- 首页探索卡片点击（头部、底部入口与卡片空白 / 纹样区域）在新标签页打开本地页面或 `link:` 配置的 URL，所有外链带新窗口保护与提示；本地探索详情页为独立布局（无全站 header/footer），页面自带结构、`h1` 与可选 `page.css` / `page.js` 生效；
- `/this/path/does-not-exist` 返回 404 且**样式完整**（验证根绝对路径）、按钮「返回首页」/「浏览文章」可用；
- `/feed.xml`、`/sitemap.xml`、`/favicon.ico`、`/site.webmanifest` 返回 200；
- 深浅主题切换、归档筛选（含 URL 参数恢复与空状态）、无 JS 降级、移动端 ≤480px 布局正常；
- 若本次涉及快照刷新，核对首页贡献卡与项目卡最新 commit 链接已显示新数据。

建议检查频率：每次发布后；定时任务后抽查一次；每月复核一次 Actions 运行状态与快照年龄。

## 6. GitHub 数据快照与刷新

快照提交、部署时刷新与本地刷新接口的取舍见 [ADR 0005](decisions/0005-local-refresh-service.md)。

### 6.1 数据来源

首页 Hero 右侧贡献拼格与项目卡不请求 GitHub：

- `assets/data/contributions.json`：贡献日历快照；`npm run sync` 据此渲染 `index.html` 的 `sync:contributions` 区域；
- `assets/data/repos.json`：公开非 fork 仓库与各仓库最新 commit 快照；`sync` 据此渲染首页项目卡与 `projects.html`。

仓库内快照既是离线回退，也是本地构建的数据源；CI 与 `npm test` 不访问网络。

### 6.2 自动刷新（部署时）

`.github/workflows/deploy.yml` 在每次部署（push `main`、手动 `workflow_dispatch` 与每 6 小时 `schedule`，`cron: '23 */6 * * *'`，UTC）时，都在构建前依次执行：

1. `npm run contributions` 抓取最新贡献日历；失败（网络、代理或 GitHub 页面结构变化）时只输出 `::warning`，脚本不写文件，保留已提交快照，部署继续；
2. `npm run repos` 抓取公开仓库列表与各仓库最新 commit 编号（`commits?per_page=1`，只保留 40 位完整 SHA，卡片显示 7 位短编号；Actions 注入只读 `GITHUB_TOKEN` 提升 API 配额）；列表失败只 warning 并保留快照，单个仓库 commit 失败沿用上一份快照中该仓库编号，不写空行；
3. `npm run sync` 重新渲染首页 `sync:contributions` 与 `sync:projects` 区域；
4. `npm run build`、`npm test`（与推送时相同的质量门）与 `npm run check:sync`；
5. 上传 `_site/` 部署，本次部署直接使用刚抓取的新数据。

所有部署任务**不向仓库提交任何东西**（`permissions` 仍为 `contents: read`）：刷新只发生在 runner 工作区，`assets/data/*.json` 在仓库中保持已提交快照不变，作为离线回退与本地构建数据源；也不会出现「定时提交把内容规范化、增删或手改带进 `main`」的问题。

需要更新仓库快照时，在本地运行：

```bash
npm run contributions
npm run repos
npm run sync
# 只提交 assets/data/*.json 与（如有变化的）首页 sync: 区间源文件
```

### 6.3 本地刷新（首页按钮 / 接口）

首页贡献卡右上角刷新按钮（`aria-label="刷新 GitHub 贡献"`）无 JS 时保持 `hidden`；`site.js` 绑定后才显示。

**本地（`npm run serve`）**：点击后卡片头部 `updated` 注记切换为 `updating…`（`data-state="updating"`），按钮向同源 `POST /__refresh` 发请求，服务端依次运行 `contributions.cjs → repos.cjs → sync.cjs → build.cjs`。成功后页面以 `no-store` 重读 `assets/data/contributions.json` 与 `assets/data/repos.json`，重绘贡献拼格、统计与项目卡最新 commit 链接，注记改写为 `updated YYYY.MM.DD HH:MM:SS`（本地时间精确到秒，`data-state="updated"`）；卡片底部状态区只在出错时显示错误信息，失败时注记恢复刷新前的值。

接口防护：只接受 `POST`；校验 `Host` 为回环地址、`Origin` 与 `Sec-Fetch-Site` 同源；并发点击返回 409；抓取失败保留已提交快照并返回 502 与出错步骤；子进程继承当前环境，`HTTPS_PROXY` 对刷新接口同样生效；单步超时 120 秒。安全细节见 [`security.md`](security.md)。

**线上（GitHub Pages）**：纯静态托管没有后端，按钮只以同源相对路径重新读取已部署的 `assets/data/contributions.json` 与 `assets/data/repos.json`，重绘贡献卡与项目卡最新 commit 链接，注记保持贡献快照抓取日期（`updated YYYY.MM.DD`），状态提示为「已读取线上快照；新数据随每次部署与每 6 小时的定时刷新更新」。它不会请求 GitHub；新数据来自每次部署或每 6 小时定时刷新时在 runner 中抓取的快照。

### 6.4 抓取失败与离线解析

抓取失败（网络、代理或 GitHub 改动页面结构）时，可把 <https://github.com/users/ziangdotz/contributions> 另存为 HTML，再离线解析：

```bash
node scripts/contributions.cjs --file .tmp-art/contributions.html
npm run sync
```

需要代理时设置 `HTTPS_PROXY=http://127.0.0.1:7890`（或 `ALL_PROXY`，脚本会走 CONNECT 隧道）。未设置这些环境变量时，`scripts/lib/http.cjs` 会读取操作系统手动代理设置（Windows 注册表 `Internet Settings` 的 `ProxyEnable` / `ProxyServer`，macOS 的 `scutil --proxy`），使只靠系统代理访问 GitHub 的机器也能使用刷新按钮。

脚本会校验日历单元格数量与总和，与 GitHub 页面「N contributions」不一致时直接报错，不会写出悄悄变空的快照；输出格式固定（一天一行、LF、末尾换行），内容未变时不重写文件。抓取失败不会改动已提交快照，下一次部署或定时刷新继续使用它并输出 warning。提交 `assets/data/*.json` 后，下一次部署的 `npm run build` 会据此重渲染首页；`npm run check:sync` 可在本地确认生成器幂等、没有漂移（不写文件、不需要网络）。

## 7. 回滚与恢复

| 场景 | 处理步骤 |
| --- | --- |
| 内容 / 代码发布引入回归 | 在 `main` 上 `git revert <commit>` 并推送，等待 `deploy.yml` 重新构建部署；不要直接改生成的 `_site/` |
| 需要恢复到较早版本 | 优先 `git revert` 形成新的反向提交（保留历史）；若必须重置分支，需确认团队 / 权限策略并在本地验证 `npm run build && npm test` 后再强推，避免丢失他人提交 |
| 定时快照抓取导致页面异常 | 定时任务不回写仓库；若已回退到异常本地提交的快照，恢复 `assets/data/*.json` 到上一个有效版本后推送 |
| Pages 部署失败 | 查看 Actions 日志中 `build` / `test` / `upload` / `deploy` 步骤；测试失败按 [`quality.md`](quality.md) 修复后重推；环境设置问题检查 Settings → Pages → Source |
| Pages 404 或样式丢失 | 确认 `_site/` 包含 `.nojekyll` 与白名单文件；确认 404 页面只使用根绝对路径；检查是否误删 `/assets` 或未更新 `PUBLISH` |
| 本地预览服务异常 | 停止进程释放端口；检查 `Host` / `Origin` / 并发限制；确认没有把端口转发到公网 |
| 快照损坏 | 用 Git 恢复上一份有效 `assets/data/*.json`，或重新抓取；`npm test` 校验快照格式与卡片一致性 |

## 8. 缓存

GitHub Pages 对静态文件设置较短的默认缓存。CSS / JS / 字体引用目前没有内容哈希，改版后用户可能需要强制刷新。

若日后需要长期缓存，可在 `sync` 或 HTML 中给 `style.css` / `site.js` 加 `?v=<hash>` 查询串（部署仍是纯静态），并同步更新 `docs/architecture.md` 与测试。当前发布后若发现样式未更新，先确认浏览器 / CDN 缓存与部署完成状态。

## 9. 字体子集重建

`assets/fonts/InterVariable.woff2` 只保留拉丁字母、常用标点与箭头，中文走系统字体栈。

先在临时目录取回完整字体。完整字体在上游提交 `05cae8d` 中（用 `git log --all --oneline -- assets/fonts/InterVariable.woff2` 确认当前哈希；如果历史被改写，从 [Inter 上游](https://github.com/rsms/inter/releases) 下载）：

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

保留 `opsz` / `wght` 两个可变轴；丢弃 `ss*` / `cv*` 风格集是为了体积。如果页面新用到的拉丁字符不在 `unicode-range` 内，测试会直接报出码位，把它加进 `--unicodes` 与 `style.css` 的 `unicode-range` 即可。字体体积必须保持 ≤80 KB。`.tmp-art/` 已在 `.gitignore` 中排除。

## 10. 图标与预览图维护

- `assets/img/icon.svg` 是图标母版：圆角方形底 `#101010`、白色闪电 Z、右下角 `#6aa9f0` 蓝点；页头 `.brand-mark` 引用同一套路径；
- `favicon.ico` 由 `favicon-16.png` 与 `favicon-32.png` 打包而成（PNG-in-ICO）；
- 其他图标在 `assets/img/`：`favicon-16/32.png`、`apple-touch-icon.png`、`icon-192/512.png`、`icon-maskable-512.png`、`og-image.png`（1200×630，左上角品牌块与图标同源）；
- `site.webmanifest` 引用的图标必须真实存在（测试校验）；
- 修改图标母版后需同步重新导出各尺寸 PNG / ICO / OG 图，保持视觉一致并更新测试与文档（如涉及尺寸声明）。

## 11. 404 与路由排查

`404.html` 在 GitHub Pages 上会针对**任意路径**返回，因此：

- 所有 `href` / `src` 必须根绝对（`/assets/...`、`/#writing`、`/`），测试强制检查；
- 不要添加相对路径；新增链接必须 `/` 开头；
- 主按钮「返回首页」指向 `/`，次按钮「浏览文章」指向 `/#writing`；常用页面链接到首页锚点与 GitHub 主页；
- 排查时用深层不存在路径（如 `/a/b/c/does-not-exist`）验证样式与脚本完整。

## 12. 隐私与数据

- 无第三方脚本、字体、统计或 Cookie；测试检查运行时资源只指向本站或 GitHub 主页链接；
- 唯一存储键：`localStorage['site-theme']`，值为 `light` / `dark`；Shift + 点击主题按钮删除该键，回到跟随系统；
- 仓库内不应提交 `.env` 或任何个人数据；`.gitignore` 已排除 `.env*`、`.tmp-art/` 等；
- 数据快照只包含公开 GitHub 数据与卡片所需字段；
- 安全事件与漏洞披露流程见 [`security.md`](security.md) 与根目录 [`SECURITY.md`](../SECURITY.md)。

## 13. 例行维护清单

| 频率 | 检查项 |
| --- | --- |
| 每次发布 | Actions 成功；发布后自检路径正常；无生成物误提交；`CHANGELOG.md` 与文档同步；文档 / 链接检查通过 |
| 每周 / 每次内容更新 | 抽查最近一次部署与定时部署状态；确认首页贡献 / 仓库数据在每次部署时与 6 小时内刷新 |
| 每月 | 检查快照年龄、Actions 权限与 Dependabot 的 GitHub Actions 更新 PR；复核 404 / 归档 / 无 JS 降级；清理本地 `.tmp-art/` |
| 每季度 | 复核 Node 版本支持与浏览器基线；对照 [`quality.md`](quality.md) 手动检查项与 [`README.md`](README.md) 所有权复核节奏检查文档是否过期 |
| 按需 | 字体子集重建、图标 / OG 图更新、代理或 GitHub 页面结构变化后的抓取脚本修复、许可证或平台设置变更、架构决策新增 ADR |
