# 文档写作与维护规范

> 文档类型：Documentation Standard · 读者：文档作者 / 贡献者 · 状态：生效中
>
> 事实来源：`README.md`、`docs/**`、根目录协作元文件、`tests/site.test.cjs`

本规范约束 `README.md`、`docs/**`、根目录 `CONTRIBUTING.md` / `SECURITY.md` 以及脚本与模板中的说明性注释。目标是让文档可查找、可验证、可维护，而不是堆砌说明。

## 1. 文档分类

| 类型 | 回答的问题 | 本仓库位置 | 示例 |
| --- | --- | --- | --- |
| 入口 / Overview | 项目是什么、如何开始 | 根 `README.md`、`docs/README.md` | 项目定位、命令、目录总览 |
| 指南 / How-to | 如何完成一项具体任务 | `docs/content.md`、`docs/contributing.md`、`docs/operations.md` | 新增文章、本地预览、发布、回滚 |
| 参考 / Reference | 精确的字段、token、模块、命令与契约 | `docs/architecture.md`、`docs/design-system.md`、`docs/content.md` | front matter 字段表、token 表 |
| 术语 / Glossary | 统一跨文档术语，避免同义词漂移 | `docs/glossary.md` | 内容集合、快照、共享壳 |
| 规范 / Standard | 必须遵守的工程与排布规则 | `docs/standards/` | 目录职责、命名、文档写作 |
| 策略 / Policy | 安全、隐私、许可与支持边界 | `docs/security.md`、`SECURITY.md` | 漏洞披露、隐私边界 |
| 决策 / ADR | 为什么做出某个架构选择 | `docs/decisions/` | 无打包器、单份 `light-dark()` |
| 运维手册 / Runbook | 发布、监控、故障时按步骤做什么 | `docs/operations.md`、`docs/quality.md` | 定时刷新失败、字体重建 |
| 变更记录 / Changelog | 面向访客与维护者的版本变化 | 根目录 `CHANGELOG.md` | `Unreleased`、新增 / 变更 / 修复 |

一份文档可以混合指南与参考，但标题必须明确边界；不要把教程、规范和决策混成一篇不断膨胀的笔记。根目录 `README.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md`、`SECURITY.md`、`CHANGELOG.md` 以及 GitHub Issue / PR 模板保持平台惯例格式，不强制套用工程文档元信息。

## 2. 文档元信息

每份 `docs/` 下的正式文档（索引 `docs/README.md`、`docs/decisions/README.md` 同样适用；ADR 使用独立模板，`docs/decisions/TEMPLATE.md` 是模板本身）在 H1 后使用两段引用块标注元信息：

```markdown
> 文档类型：<类型> · 读者：<目标读者> · 状态：生效中
>
> 事实来源：<实现文件 / 工作流 / 测试等单一事实来源>
```

要求：

- **类型**取自第 1 节；**状态**使用 `生效中` / `草案` / `已废弃`。
- **事实来源**指向真正决定行为的文件或命令，而不是另一份文档。
- 元信息中不写 `README` 等模糊指代；必须写完整文件名或相对仓库根路径（如 `README.md`、`docs/README.md`）。
- 元信息两段之间使用单独一行 `>` 分隔，避免依赖 Markdown 行尾双空格的硬换行（也会触发 `git diff --check` 的尾随空白报错）。
- 文档被替代时，将状态改为 `已废弃` 并链接替代文档；不要直接删除仍在外部引用的路径。

## 3. 结构与标题

- 每份文档只有一个 H1，标题直接说明主题（如「系统架构」「内容维护」），不使用口号式标题。
- H1 之后先给出一段 2–5 句的摘要，说明本文解决什么问题、读者能获得什么。
- 超过约 200 行的文档应在摘要后提供目录（手写锚点或简洁列表均可）。
- 标题层级不跳级：H2 为一级主题，H3 为子主题；不要用 H4 以下作为主要组织手段。
- 章节顺序遵循「背景 / 目标 → 规则 / 契约 → 示例 → 检查 / 故障处理」。
- 表格用于字段、token、命令、职责矩阵等结构化契约；步骤说明使用有序列表；不要用大段表格承载叙事。

## 4. 语言与语气

本仓库文档以中文技术写作为主，保留必要的英文术语与代码标识：

- **直接、可执行**：使用「必须 / 应该 / 可以」表达规范等级；避免「最好」「尽量」「大概」。
- **术语一致**：固定使用「内容源」「构建产物」「部署产物」「质量门」「快照」「归档页」「front matter」「facets」等词，不在同义词之间来回切换。
- **首字母缩写首次出现给出全称**：例如「ADR（Architecture Decision Record）」「CI（Continuous Integration）」。
- **中英文混排**：中文句子使用全角标点；代码、命令、路径、字段名用行内代码包裹，代码块标明语言。英文缩写、项目名与代码之间无需刻意加空格，以同段落一致为准。
- **避免时间敏感表述**：不写「目前最新」「最近刚加上」；需要版本 / 状态时使用明确的状态词与变更记录。
- **不重复实现**：同一事实只在一个文档详细定义，其它文档链接过去；聚合页可以用表格摘要，但不得产生互相矛盾的细节。

## 5. 示例与链接

- **命令示例**必须能在仓库根目录直接运行；多参数命令优先写成单行，兼容 Windows PowerShell 与 POSIX shell；确有平台差异时分别说明（如字体重建中的二进制重定向）。
- **字段示例**要符合真实 schema 与命名；不要用 `foo`、`bar` 代替真实路径或字段。
- **代码片段**只保留理解规则所需的最小上下文，并确保引用的文件名、CSS 类、函数名与仓库一致。
- **站内链接**使用相对路径，例如从 `docs/` 指向 `[运维手册](operations.md)`，从 `docs/standards/` 指向 `[运维手册](../operations.md)` 或同目录的 `[仓库规范](repository.md)`；跨目录时用 `../` 并人工核对。
- **外部链接**只用于必要的上游规范（WCAG、Node、GitHub Docs 等），并优先链接稳定页面。
- **不再引用生成产物作为源**：文档应指向 `pages/**/正文.md`、`scripts/`、`assets/css/style.css` 等源文件，而不是 `writing.html`、`_site/` 等生成结果（除非说明验证步骤）。
- **链接由测试守护**：`npm test` 会剥除围栏 / 行内代码后检查文档相对链接目标、同文件与跨文件标题锚点（按 GitHub 标题 slug 规则）、`npm run <script>` 命令是否存在于 `package.json`、`docs/README.md` 索引覆盖、长文档目录、单 H1 与行尾空白；新增或重命名文档后必须让测试通过。

## 6. 变更同步规则

以下变更必须与文档同一次提交：

| 代码 / 行为变更 | 必须更新的文档 |
| --- | --- |
| 新增 / 修改 front matter 字段、目录规则、Markdown 能力 | `docs/content.md`、必要时 `templates/` 内说明 |
| 修改 token、组件、布局、响应式或可访问性契约 | `docs/design-system.md` |
| 修改脚本职责、构建白名单、工作流或数据流 | `docs/architecture.md`、相关 `operations.md` |
| 修改测试策略、质量门或浏览器基线 | `docs/quality.md` |
| 修改发布流程、定时刷新、回滚、缓存或本地服务 | `docs/operations.md`、必要时 `docs/security.md` |
| 修改目录、命名、公共 URL 或文件放置 | `docs/standards/repository.md`、`README.md`、相关测试 |
| 新增 / 变更术语或跨文档概念 | `docs/glossary.md` 及相关文档 |
| 用户可见功能、修复、流程或工程基线变化 | `CHANGELOG.md` 的 `Unreleased` 段 |
| 架构决策、技术选型或不可逆取舍 | 新增 / 更新 ADR，并更新 `decisions/README.md` |
| 新增命令或 npm script | `README.md`、`docs/operations.md`、`docs/contributing.md` 中相关部分 |
| 安全边界、隐私、第三方资源或供应链变化 | `docs/security.md`、`SECURITY.md`（若披露流程变化） |
| 新增 / 删除正式文档或调整文档目录 | `docs/README.md` 文档地图、`docs/standards/repository.md` 目标树与文档检查测试 |

文档修改后至少运行 `git diff --check` 与 `npm test`，确认没有行尾空白错误、相对链接（含跨目录 `../`）、元信息或文档地图遗漏。Markdown 链接由测试自动校验；外部链接仍应人工确认可访问。

## 7. ADR 规范

ADR（Architecture Decision Record）用于记录**影响架构、跨模块契约、运维方式或长期维护成本**的决定。

- 文件位置：`docs/decisions/NNNN-<slug>.md`，编号从 `0001` 递增，不复用已删除编号。
- 必须包含：标题、状态、日期、背景（问题与约束）、决定、后果（好处 / 代价）、何时重新考虑。
- 状态取值：`提议中` / `已采纳` / `已取代` / `已废弃`；被取代时保留原文并链接新 ADR。
- 决定一旦采纳，不静默改写历史；需要改变时新建 ADR 并在旧 ADR 标注替代关系。
- 模板见 [`decisions/TEMPLATE.md`](../decisions/TEMPLATE.md)，索引见 [`decisions/README.md`](../decisions/README.md)。

## 8. 评审与维护

- **作者自检**：标题层级、元信息、示例可运行、相对链接正确、与实现一致、没有复制粘贴造成的陈旧段落；用户可见变更已记录到 `CHANGELOG.md`。
- **评审者视角**：以目标读者身份能否按文档完成操作；新增约束是否说明原因与失败后果；是否遗漏测试或迁移步骤；是否同步 `docs/README.md` 索引与相关规范。
- **周期性复核**：按 `docs/README.md` 的所有权与复核节奏执行；每次发布相关变更时同步复核，重大改版或架构变更时检查文档地图与 ADR 是否仍准确。
- **废弃流程**：标记状态 → 指向替代文档 → 更新所有入链与文档地图 → 评估是否保留一版作为历史记录。
- **自动化检查**：`tests/site.test.cjs` 的文档检查覆盖单 H1、正式文档元信息、长文档（>200 行）目录、相对链接与标题锚点、`npm run` 命令引用、`docs/README.md` 索引覆盖、ADR 头部与 `CHANGELOG.md` / `.github/` 协作基线文件；不通过时先修文件，不要删除断言。

## 9. 文档评审清单

- [ ] 标题与摘要能让读者在 10 秒内判断是否找对了文档
- [ ] 元信息完整，事实来源指向真实文件
- [ ] 命令、路径、字段、类名与当前仓库一致
- [ ] 相对链接与标题锚点可解析，引用的 `npm run` 命令存在；超过 200 行的文档带目录
- [ ] 约束能对应到测试 / 工作流或明确的手动检查
- [ ] 新增 / 修改内容已同步到相关文档、`docs/glossary.md`、`CHANGELOG.md` 与目录树
- [ ] 链接可解析，代码块语言标注正确
- [ ] `npm test` 与 `git diff --check` 通过
