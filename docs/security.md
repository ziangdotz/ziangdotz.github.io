# 安全与隐私

> 文档类型：Security & Privacy Reference · 读者：维护者 / 安全评审 / 贡献者 · 状态：生效中
>
> 事实来源：`scripts/serve.cjs`、`assets/js/site.js`、`scripts/build.cjs`、`.github/workflows/`、`tests/site.test.cjs`

## 1. 安全模型概述

本站是部署在 GitHub Pages 上的**纯静态站点**：

- 生产环境没有自建服务器、数据库、登录、表单提交或服务端渲染；访客只能读取公开静态文件。
- 仓库唯一的本地 HTTP 服务是开发用的 `scripts/serve.cjs`，仅监听回环地址 `127.0.0.1`，不用于生产。
- 数据抓取脚本（`contributions.cjs`、`repos.cjs`）只在本地、CI 或本地刷新接口中运行；浏览器运行时不访问 GitHub API 或任何第三方域名。
- 站内内容由仓库作者通过 Git 提交维护，不存在不受信任的用户输入进入 HTML 渲染的路径。

因此主要风险面不是传统 Web 应用漏洞，而是：**供应链、发布内容错误、第三方请求 / 隐私泄漏、本地开发服务被滥用、快照数据异常**。

## 2. 资产与数据分类

| 资产 | 位置 | 敏感性 | 控制措施 |
| --- | --- | --- | --- |
| 站点源码与内容 | 仓库 | 公开（个人站点） | Git 权限、PR 评审、CI 测试 |
| 构建 / 部署工作流 | `.github/workflows/` | 公开 | 最小权限、固定触发范围、无写入仓库令牌 |
| GitHub 快照 | `assets/data/*.json` | 仅包含公开 GitHub 数据 | 字段白名单、解析校验、失败保留旧快照 |
| 本地环境变量 / 代理配置 | 开发者机器 | 可能含凭据 | `.gitignore` 排除 `.env*`；不写入仓库或日志 |
| 本地预览服务 | `127.0.0.1` | 仅本机 | 回环绑定、同源校验、路径 / dotfile 过滤 |
| 浏览器偏好 | `localStorage['site-theme']` | 非敏感偏好 | 仅存 `light` / `dark`，Shift + 点击可删除 |

仓库**不应提交**：`.env` / `.env.*`、个人敏感数据、访问令牌、私钥、本地临时抓取文件（`.tmp-art/`）或任何第三方跟踪脚本。

## 3. 运行时隐私边界

- **无第三方运行时请求**：不加载第三方脚本、统计、字体、图片或 iframe；Inter 字体与图标均为本地资源。
- **无 Cookie / 无指纹采集**：不设置 Cookie，不读取除 `site-theme` 之外的浏览器存储；不收集访客数据。
- **外部链接**：页面中的 GitHub 主页 / 仓库 / commit 链接，以及探索条目通过 `page.html` front matter `link:` 配置的外部地址，都是普通锚点（`target="_blank"`、`rel` 含 `noopener` 与 `noreferrer`，并带视觉隐藏的「（新窗口打开）」提示），只有访客主动点击才会离开本站；`link:` 只接受绝对 `http` / `https` URL，相对路径或 `javascript:` 等协议会让 `sync` 失败。
- **快照仅来自公开数据**：GitHub 贡献日历与公开仓库元数据本身公开；快照只保留渲染卡片所需字段。
- **主题引导脚本**：内联执行，仅在首屏前读取 / 写入 `site-theme` 并设置 `color-scheme` 与 `theme-color`，不发起网络请求。

站点文件与运行时资源由 `tests/site.test.cjs` 检查：运行时资源与内联 URL 不允许非白名单域名；所有外部 `<a href="https?://…">` 必须带 `target="_blank"` 与含 `noopener` / `noreferrer` 的 `rel`，不得作为脚本、样式、图片、iframe 或 fetch 目标。

## 4. 供应链与依赖策略

- **零 npm 运行时 / 开发依赖**：`package.json` 不声明 `dependencies` 或 `devDependencies`，不存在 `package-lock.json` / `node_modules` 依赖锁定面（`node_modules/` 仍被 `.gitignore` 排除）。
- **仅使用 Node 内置模块**：脚本只依赖 Node.js ≥ 20 自带能力；升级 Node 版本由 CI 矩阵（20 / 22）验证。
- **GitHub Actions**：仅使用官方 `actions/*` 与 Pages 动作（`checkout`、`setup-node`、`configure-pages`、`upload-pages-artifact`、`deploy-pages`）。`.github/dependabot.yml` 按月检查 `github-actions` 生态版本更新，分组为一个 PR 并需通过 CI 与 [CODEOWNERS](../.github/CODEOWNERS) 评审；托管平台标签仍可能被移动，需要更高保证时在独立变更中固定到 commit SHA。
- **问题与披露入口**：`.github/ISSUE_TEMPLATE/` 只提供缺陷与改进表单，`config.yml` 将安全漏洞引导至 GitHub Security Advisory 私密报告渠道，不接收公开漏洞细节；`.github/CODEOWNERS` 指定默认评审维护者。
- **最小权限**：CI 仅 `contents: read`；部署任务 `contents: read`、`pages: write`、`id-token: write`，不授予写入仓库内容的权限。
- **无秘密依赖**：构建与部署不需要自定义 Secrets；`GITHUB_TOKEN` 仅由 Actions 运行时注入，部署工作流的 `Refresh repositories` 步骤只读引用 `github.token` 以提升 GitHub API 速率配额，不写入快照、日志或仓库。
- **外部抓取隔离**：只有 `.github/workflows/deploy.yml` 的部署任务（push / 手动 / 定时）会运行 `contributions.cjs` 与 `repos.cjs`；普通 PR 的 CI 与 `npm test` 保持离线。

## 5. 本地预览服务安全（`scripts/serve.cjs`）

`POST /__refresh` 会执行抓取与重建子进程，因此有明确防护：

- 仅绑定 `127.0.0.1`，不监听局域网 / 公网地址。
- 校验 `Host` 必须为回环主机（`127.0.0.1` / `localhost` / `[::1]`），抵御 DNS rebinding。
- 校验 `Origin` 与 `Sec-Fetch-Site`（如存在）为同源 / `none`，拒绝跨站触发。
- 只接受 `POST`（其他方法返回 405）；并发刷新返回 409；单步超时 120 秒。
- 失败时返回 502 与出错步骤摘要，不覆盖已提交快照。
- 静态文件服务拒绝路径穿越与 `\0` / 反斜杠，隐藏 dotfile 与 `node_modules`，仅服务仓库根及其子路径。

不要把该服务暴露到公网或通过端口转发共享；需要远程预览时使用只读静态托管或受控的私有环境。

## 6. 浏览器与 DOM 安全

- 文章 Markdown 渲染器对全部文本先做 HTML 转义，不支持原始 HTML，避免不可信 `<script>` / 标签注入。
- 探索页 `page.html` 负责自定义整页 `<body>`（无全站 header/footer），作为受信任的作者 HTML 仍需经 PR 评审，禁止粘贴外部脚本或内联事件处理器；该信任边界见 [ADR 0004](decisions/0004-explore-bare-layout.md)；外部跳转只能通过 front matter `link:` 配置（校验为 http/https），由生成器统一输出 `target="_blank" rel="noopener noreferrer"` 与视觉隐藏新窗口提示。
- `site.js` 不拼接不可信 HTML；归档筛选只读取页面自带 `data-*` 属性并切换 `hidden`。
- 页面无用户输入落库、无 `eval`、无动态脚本加载；发布产物由白名单复制，不包含 `scripts/`、`docs/`、`tests/` 或 `.env*`。
- `site.js` 不包含 `http(s)://` 字面量；刷新只请求同源 `/__refresh` 与 `assets/data/*.json`。

## 7. 威胁模型与缓解

| 威胁 | 可能性 | 影响 | 缓解 |
| --- | --- | --- | --- |
| 误提交生成物 / 临时文件 / secrets | 中 | 中 | `.gitignore`、PR 评审、`git status` 检查、无秘密依赖 |
| 依赖供应链攻击 | 低（无 npm 依赖；仅 Actions 与托管平台） | 高 | 零依赖策略；仅使用官方动作并最小权限；Dependabot 月度 PR + CI + CODEOWNERS 评审 |
| 跨站请求本地刷新接口 | 低（仅本地） | 中 | 回环绑定 + Host / Origin / Sec-Fetch-Site 校验 + 方法 / 并发限制 |
| 路径穿越读取仓库外文件 | 低（仅本地） | 高 | `resolveTarget` 限定在仓库根、拒绝 `..` / `\0` / 反斜杠 / dotfile |
| 快照被上游异常数据污染 | 中 | 低 | 解析严格校验、字段白名单、校验失败不写入 |
| 第三方脚本 / 跟踪 | 低 | 中 | 测试只允许本站白名单资源；无运行时第三方集成 |
| 外部链接钓鱼 / 反向标签页劫持 | 低（作者配置） | 中 | `link:` 仅接受 http(s)；所有外链强制 `target="_blank"` + `noopener noreferrer` 与视觉隐藏提示 |
| 恶意 / 错误内容发布 | 低 | 中 | 所有变更经 Git 评审与 CI；探索页 HTML 由作者维护 |
| 404 页面相对路径失效 | 中 | 低 | 测试强制 404 只使用根绝对路径或外部链接 |

## 8. 漏洞披露与响应

1. **报告渠道**：请通过仓库的 GitHub「Security → Report a vulnerability」私密披露，或直接联系维护者；不要在公开 issue / PR 中披露可利用细节。`.github/ISSUE_TEMPLATE/config.yml` 的链接指向同一私密入口；如私密报告功能暂不可用，请直接通过维护者 GitHub 主页联系。
2. **报告内容**：受影响的路径 / 功能、复现步骤、影响评估、建议修复（如有）。
3. **响应流程**：确认收到 → 初步评估 → 修复并补充测试 → 通过正常发布流程部署 → 视情况在变更说明中致谢。
4. **本地预览接口问题**：若怀疑 `/__refresh` 被滥用，立即停止本地服务、检查端口绑定与日志，并检查快照文件是否被意外改动。
5. **Actions 更新问题**：Dependabot 生成的 Actions PR 必须由维护者核对上游发布说明与权限变化后再合并，不自动启用 `automerge`。
6. **凭据泄漏**：若误提交 token 或环境文件，立即在对应平台吊销 / 轮换凭据，再从 Git 历史中清理；仅删除最新提交不够。

## 9. 安全评审清单

修改涉及运行时资源、工作流、本地服务、快照或 HTML 渲染时，确认：

- [ ] 没有引入第三方运行时域名、脚本、字体或跟踪
- [ ] 没有新增 npm / 外部依赖（如有，已通过 ADR 并评估风险）
- [ ] Actions 权限未扩大，未新增写入仓库或自定义 secrets 暴露；Actions 版本更新经 Dependabot PR 与 CI 评审
- [ ] Issue / PR 模板与 `SECURITY.md` 的私密披露路径保持有效，未引导公开漏洞细节
- [ ] `scripts/serve.cjs` 的绑定地址、同源校验、方法限制、路径过滤未被削弱
- [ ] Markdown / HTML 渲染仍保持转义与白名单边界
- [ ] `site.js` 无 URL 字面量、无 `console.*`、无跨域请求
- [ ] 新增外部链接有明确来源（GitHub 或探索 `link:`），均带 `target="_blank"` 与 `rel` 保护
- [ ] 快照解析失败时仍保留旧快照
- [ ] 相关测试与 `docs/security.md` 已更新
