# ADR 0001：没有打包器，只有零依赖生成脚本

- 状态：已采纳（2026-12-16 修订：引入零依赖 `npm run build` 与 Actions 部署，仍无打包器/第三方依赖）
- 日期：2026-12-01

## 背景

个人主页常见做法是选框架、配路由、接 CMS、写构建脚本。对单个作者、改版以月计、目标浏览器是近两年主流版本的个人站点，
构建链带来的收益（模块拆分、语法降级、压缩）被稀释，成本（依赖腐烂、锁文件冲突、传递依赖补丁导致 CI 失败）却一分不少。

最初的做法是连生成脚本都不在部署时运行：内容生成只在本地跑，产物提交进仓库，Pages 直接发布根目录。
但随后内容迁到 `pages/`、加入 Markdown 渲染、首页卡片、sitemap、feed 与跳转存根，
「提交产物」开始制造漂移风险——改了 `正文.md` 却忘了同步，仓库里同时存在源文件与旧产物。

## 决定

- 仍然**不引入框架、打包器或任何 npm 依赖**；生成器是普通 Node 脚本（`scripts/sync.cjs`、`scripts/build.cjs`），只用内置模块
- 内容以源文件提交：`pages/**/正文.md`、`pages/**/page.html` 与 `assets/data/*.json` 快照
- `npm run build` 在本地与 CI 运行：先 `sync` 渲染页面、首页卡片、sitemap、feed、跳转存根，再按白名单收集到 `_site/`
- GitHub Actions（`.github/workflows/deploy.yml`）在推送 `main` 后 build → test → 上传 `_site/` 为 Pages artifact
- 生成结果（`pages/**/index.html`、`sitemap.xml`、`feed.xml`、`writing/*.html`、`explore/*.html`、`_site/`）不提交，已 gitignore
- 首页 `index.html` 是手写源文件，只有 `<!-- sync:... -->` 区间由生成器维护
- 质量门是零依赖的 `node:test`（`tests/site.test.cjs`），CI 在 Node 20 / 22 矩阵上先 `npm run build` 再 `npm test`
- 抓取 GitHub 数据的脚本（`contributions.cjs`、`repos.cjs`）只在本地手动运行，写出提交的快照；CI 不联网

## 后果

好处：

- 写 md → push → 自动渲染部署，不需要在本地跑生成器，也不存在「忘了同步」的产物漂移
- 仓库里只有源文件，没有需要维护的依赖，CI 不需要 `npm install`
- 读者加载的只有原生 HTML / CSS / JS，没有第三方运行时
- 文章元数据只写一遍，派生内容（首页卡片、sitemap、feed、元信息）由脚本统一生成

代价：

- 没有模块系统：CSS 单文件、JS 单文件，靠 `@layer` 与注释分区自律
- 没有压缩与语法降级：代码需要避开过新的语法
- 生成逻辑要自己维护（Markdown 渲染器是自写的小子集，模板由 `new.cjs` 读取后替换）
- 本地预览需要先 `npm run build`（或 `npm run sync`），不能直接双击源文件

## 何时重新考虑

1. 需要多语言，且生成器的模板拼接开始重复
2. 样式需要预处理器或 CSS 模块，`@layer` 已无法控制耦合
3. 需要资源哈希、代码分割或对旧浏览器做语法降级
