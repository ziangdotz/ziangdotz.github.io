# 开发与协作规范

> 文档类型：Guide · 读者：贡献者 / 维护者 · 状态：生效中
>
> 事实来源：`package.json`、`tests/site.test.cjs`、`.github/workflows/`、`.editorconfig`

## 1. 环境与起步

- Node.js **≥ 20**（CI 矩阵为 20 / 22）。
- 无 npm 依赖，**不需要执行 `npm install`**；`node_modules/` 已被 `.gitignore` 排除。
- 文本统一 UTF-8 无 BOM、LF 换行、2 空格缩进，由 `.editorconfig` 与 `.gitattributes` 约束。
- 本地起步：

```bash
npm run build
npm test
npm run serve   # http://127.0.0.1:8000/
```

> 直接双击 HTML 文件不可用：站点使用根绝对路径 `/assets/...`，且主题引导脚本与本地刷新依赖 HTTP 同源环境。

## 2. 工作流

1. **同步最新 `main`**，从 `main` 创建短生命周期分支（如 `feat/archive-filter`、`fix/mobile-cover`）。
2. **先读相关规范**：内容改动看 [`content.md`](content.md)；UI 改动看 [`design-system.md`](design-system.md)；目录放置看 [`standards/repository.md`](standards/repository.md)；统一术语见 [`glossary.md`](glossary.md)。缺陷 / 建议优先按 `.github/ISSUE_TEMPLATE/` 对应的 Issue 表单提出。
3. **实现并同步文档**：行为、测试、文档、ADR 与 `CHANGELOG.md` 的 `Unreleased` 记录是同一个变更单元；最终由 `.github/CODEOWNERS` 的维护者评审。
4. **本地验证**：

```bash
npm run build          # 生成页面、归档页、sitemap、feed 并收集 _site/
npm test               # 全部自动化检查（含文档链接、元信息与治理基线）
npm run check:sync     # 确认生成器幂等（改过生成逻辑或源数据后额外跑）
git diff --check       # 无空白错误
```

5. **提交 PR**，填写 `.github/pull_request_template.md`；等待 CI（Node 20 / 22，包含 `npm run build`、`npm test` 与 `npm run check:sync`）通过后合并。
6. 合并到 `main` 后由 `deploy.yml` 自动重新构建、测试并发布；必要时观察 Actions 日志。

> 示例命令均在仓库根目录执行。多参数单行命令在 PowerShell、Bash 与 CI 中行为一致；若在 POSIX shell 中换行续写，请使用行尾 `\`，不要让 Markdown 保留未说明的行尾空白。

## 3. 提交规范

推荐使用 Conventional Commits 风格，与本仓库历史一致：

```text
<type>(<scope>): <简短中文描述>
```

常用 `type`：

| type | 用途 |
| --- | --- |
| `feat` | 新功能、新内容能力、新页面 |
| `fix` | 缺陷修复 |
| `style` | 仅视觉 / 排版 / 间距调整，不改行为 |
| `refactor` | 不改变外部行为的重构 |
| `docs` | 仅文档与规范 |
| `test` | 仅测试与断言 |
| `chore` | 构建、配置、依赖（虽然本项目无第三方依赖）、日常维护 |
| `perf` | 性能相关调整 |

`scope` 可使用区域或模块名，如 `home`、`archive`、`article`、`explore`、`design`、`site`、`docs`。描述使用祈使或陈述语气，避免含糊的「更新」「优化一下」；一次提交聚焦一个逻辑变更。

## 4. 编码约定

### 4.1 内容与模板

- 内容目录名 = front matter `title`；文章固定 `正文.md`，探索固定 `page.html`。
- 探索页采用独立布局：`page.html` 负责整段 `<body>` 结构，生成器只补共享 `<head>`（meta、主题引导、样式、脚本），不注入全站 header/footer；`npm run new` 会替换 `{{title}}`、`{{summary}}`、`{{kicker}}`、`{{tag}}`、`{{dateText}}` 等占位符。
- 不提交 `pages/**/index.html`、`writing.html`、`explore.html`、`projects.html`、`sitemap.xml`、`feed.xml`、`_site/`。
- 新内容优先用 `npm run new -- ...` 生成，保留模板中的示例语法；图片放 item 的 `img/`，小写 kebab-case。
- 修改首页 `index.html` 时只改手写区域，不要手改 `<!-- sync:... -->` 区间；若改了手写区域，同步更新 `scripts/lib/articles.cjs` 的 `SITE_UPDATED`。

### 4.2 CSS

- 样式只写进 `assets/css/style.css` 的对应 `@layer`：`tokens` / `base` / `components` / `pages` / `utilities` / `overrides`。
- 颜色只能用 token（`var(--*)` 或 `light-dark()` 定义在 `:root`），`components` 层不得出现 `#hex` 或 `rgb()` 字面量。
- 字号、行高使用 token 阶梯；交互尺寸、圆角、行宽复用 token；不要引入新的魔法数体系。
- 新增组件优先复用 `.ui-*`、`.archive-*` 等已有前缀，遵守 [`design-system.md`](design-system.md)。
- 响应式、粗指针触控目标、减少动效与强制颜色降级放在 `overrides` 层对应媒体查询中。

### 4.3 JavaScript

- `assets/js/site.js` 保持单个 IIFE、严格模式，不写 `console.*`；不要引入 `http(s)://` 字面量（测试强制）。
- 增强逻辑必须先检查目标元素存在，允许在任意页面安全初始化；无 JS 时页面必须仍可读、可导航。
- 不直接发起跨域请求；本地刷新只用同源相对路径与受保护的 `/__refresh`。
- 页面专属交互放 `pages/**/assets/page.js`，由 `sync` 自动注入。

### 4.4 生成器与测试

- 生成脚本只用 Node 内置模块（`node:fs`、`path`、`http`、`https`、`tls`、`child_process` 等），不得增加 npm 依赖。
- 共享内容逻辑放 `scripts/lib/`；入口脚本保持命令式编排，无副作用模块不读写文件。
- 测试使用 `node:test` 与 `node:assert/strict`；不访问外网；新页面 / 新内容会自动被测试发现，优先断言契约而非硬编码当前数量。
- 新增或修改生成结果时，考虑 `npm run check:sync` 与测试是否仍能发现漂移。

## 5. 完成定义（Definition of Done）

一个变更只有同时满足以下条件才算完成：

- [ ] 行为符合需求，错误 / 空状态 / 无 JS / 键盘 / 移动端已考虑
- [ ] 没有手改生成产物，`.gitignore` 中的文件未被加入暂存
- [ ] `npm run build` 成功
- [ ] `npm test` 全部通过（含文档链接、元信息、索引与治理基线检查）
- [ ] 涉及生成器时 `npm run check:sync` 通过
- [ ] 相关文档、[`glossary.md`](glossary.md)（如新增术语）与 [`CHANGELOG.md`](../CHANGELOG.md) 的 `Unreleased`（如用户可见变更）已更新，见 [`standards/documentation.md`](standards/documentation.md) 的变更同步表
- [ ] 需要手动浏览器验证的改动已按 [`quality.md`](quality.md) 的检查项复核
- [ ] `git diff --check` 无空白错误

## 6. 评审关注点

- **正确性**：边界条件、空状态、URL 编码、排序稳定性、错误处理与回退。
- **契约**：是否破坏共享页面 header/footer、探索详情页独立布局、sprite 配对、元信息、目录到 URL 的编码规则、touch target、对比度或缓存行为。
- **安全与隐私**：是否引入第三方请求、外链风险、secrets、路径穿越或未校验输入。
- **可维护性**：是否复用已有 token / 组件 / 库；命名是否符合标准；是否增加不必要的复杂度。
- **文档**：是否解释「为什么」；是否同步目录树 / 契约 / 测试说明；是否更新术语表、文档地图与 `CHANGELOG.md`；是否新增 ADR。
- **可访问性**：语义、键盘顺序、焦点可见性、`aria-*` 正确性、减少动效。

## 7. 架构决策流程

满足以下任一条件时先写 ADR 再实现：

- 引入或移除构建工具、依赖、外部服务；
- 改变源文件 / 生成物 / 发布边界；
- 改变公共 URL、内容集合模型或数据快照协议；
- 做出明确的长期约束（例如设计系统只支持某类浏览器）。

流程：复制 [`decisions/TEMPLATE.md`](decisions/TEMPLATE.md) → 分配下一个四位编号 → 在 PR 中讨论 → 采纳后更新 [`decisions/README.md`](decisions/README.md) 与相关架构文档。
