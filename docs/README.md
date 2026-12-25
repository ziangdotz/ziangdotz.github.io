# 文档中心

> 文档类型：Index · 读者：所有维护者 / 贡献者 / 运维人员 · 状态：生效中
>
> 事实来源：`docs/` 目录结构、各专题文档、根目录协作元文件与 `tests/site.test.cjs`

本目录是 `ziangdotz.github.io` 的工程文档中心。根目录 README 负责「是什么、怎么跑」，这里负责「为什么这样设计、按什么规范改、如何验证与发布」。

## 文档地图

| 文档 | 类型 | 解决什么问题 | 主要读者 |
| --- | --- | --- | --- |
| [`architecture.md`](architecture.md) | 架构参考 | 系统边界、模块职责、构建与部署链路、演进触发条件 | 维护者、架构评审 |
| [`design-system.md`](design-system.md) | 设计规范 | token、级联层、组件、页面模式、响应式、动效与可访问性 | 前端 / 设计 / 内容 |
| [`content.md`](content.md) | 操作指南 + 契约 | 内容目录、front matter、Markdown 支持、数据快照契约、派生内容、归档与筛选口径 | 内容作者、维护者 |
| [`glossary.md`](glossary.md) | 术语表 | 内容模型、构建产物、设计系统与协作术语的统一含义 | 所有读者 |
| [`quality.md`](quality.md) | 质量策略 | 测试如何按事故类型组织、质量门、手动检查与失败处理 | 维护者、评审者 |
| [`operations.md`](operations.md) | 运维手册 | 发布、回滚、定时刷新、字体与图标维护、缓存、404 与故障处理 | 站点运维 |
| [`contributing.md`](contributing.md) | 协作指南 | 本地开发、提交规范、完成定义与评审流程 | 贡献者 |
| [`security.md`](security.md) | 安全与隐私说明 | 安全模型、第三方边界、供应链、本地服务防护与漏洞披露 | 维护者、安全评审 |
| [`standards/repository.md`](standards/repository.md) | 仓库标准 | 目录架构、职责边界、命名规范与文件放置决策 | 所有贡献者 |
| [`standards/documentation.md`](standards/documentation.md) | 文档标准 | 文档分类、写作规范、评审与生命周期 | 文档作者 |
| [`decisions/`](decisions/README.md) | ADR | 关键架构决策的背景、决定与后果 | 所有维护者 |
| [`CHANGELOG.md`](../CHANGELOG.md) | 变更记录 | 面向访客与维护者的功能、修复与工程基线变更 | 所有读者 |

根目录协作入口：贡献流程见 [`CONTRIBUTING.md`](../CONTRIBUTING.md)，行为准则见 [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md)，安全披露见 [`SECURITY.md`](../SECURITY.md)，Issue 表单位于 `.github/ISSUE_TEMPLATE/`，PR 自检模板位于 [`.github/pull_request_template.md`](../.github/pull_request_template.md)。

## 阅读路径

### 第一次接触项目

1. 根目录 [`README.md`](../README.md) —— 了解项目定位、命令与目录总览；
2. [`architecture.md`](architecture.md) —— 理解静态生成链路与模块边界；
3. [`standards/repository.md`](standards/repository.md) —— 找到该把新文件放在哪里；
4. [`quality.md`](quality.md) —— 知道改完后如何证明没有破坏约束。

### 写文章 / 维护内容

1. [`content.md`](content.md) —— 目录、front matter、Markdown 与派生结果；
2. [`design-system.md`](design-system.md) 的「文章卡片封面」「归档页与筛选」—— 确认内容会如何呈现；
3. [`operations.md`](operations.md) 的「只写内容的工作流」—— 发布与回滚流程；
4. [`glossary.md`](glossary.md) 与 [`standards/documentation.md`](standards/documentation.md) —— 统一术语与文档写法。

### 改样式 / 加组件

1. [`design-system.md`](design-system.md) —— 先查 token 与已有组件，不重复造轮子；
2. [`standards/repository.md`](standards/repository.md) —— 确认 CSS 分层与资源归属；
3. [`quality.md`](quality.md) —— 同步测试与手动检查；
4. [`contributing.md`](contributing.md) —— 提交前自检。

### 发布 / 故障处理

1. [`operations.md`](operations.md) —— 发布、回滚、定时任务与故障手册；
2. [`security.md`](security.md) —— 涉及数据、第三方或本地服务时必读；
3. [`quality.md`](quality.md) 的「质量门」与「手动检查项」。

### 做架构决策

1. 先查 [`decisions/README.md`](decisions/README.md)，确认是否已有相关决定；
2. 按 [`decisions/TEMPLATE.md`](decisions/TEMPLATE.md) 撰写 ADR；
3. 更新 [`architecture.md`](architecture.md) 与相关规范，并同步测试或迁移步骤。

### 提交变更 / 报告问题

1. 按 `.github/ISSUE_TEMPLATE/` 的缺陷或改进表单描述问题，不包含凭据或未公开安全细节；
2. 遵守 [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md)，阅读 [`contributing.md`](contributing.md) 与 [`standards/repository.md`](standards/repository.md)，从 `main` 创建短分支；
3. 填写 [`.github/pull_request_template.md`](../.github/pull_request_template.md)，按完成定义与质量门自检；
4. 安全漏洞按 [`SECURITY.md`](../SECURITY.md) 私密披露。

## 文档原则

- **行为变更与文档同一次提交**：实现、测试、文档是一个变更单元；不允许代码已改而文档仍描述旧行为。
- **单一事实来源**：设计 token 来自 `assets/css/style.css`，内容契约来自 front matter 与 `scripts/lib/articles.cjs`，质量门来自 `tests/site.test.cjs`，工作流来自 `.github/workflows/`。文档描述并解释这些事实，不另造一套平行规则。
- **可执行优先**：命令、路径、字段名使用代码格式；示例应能在当前仓库直接运行。
- **明确规范等级**：约束性描述使用「必须 / 应该 / 可以」（对应 MUST / SHOULD / MAY），避免「最好」「尽量」这类无法验收的措辞。
- **解释为什么**：不只记录「是什么」，同时说明约束背后的风险与失败模式，方便后续演进时判断是否可以修改。
- **保持可导航**：长文档提供目录；相关文档互相链接；避免复制大段内容导致多处漂移。

文档写作与评审细则见 [`standards/documentation.md`](standards/documentation.md)。

## 文档维护

- 新增或修改行为时，同时检查「文档地图」中的相关文档是否需要更新；面向用户的行为变化同步记录到 [`CHANGELOG.md`](../CHANGELOG.md) 的 `Unreleased`。
- 删除或重命名文档时，必须更新所有引用并保留清晰的替代去向。
- 正式文档头部标注文档类型、读者、状态与事实来源；过时内容应标记为「已废弃」并指向替代文档，而不是静默保留。
- 架构级、不可逆或跨模块的取舍应记录 ADR，而不是只写在 PR 描述或代码注释里。
- 新增或修改正式文档时，运行 `npm test`：文档检查会校验单 H1、相对链接与标题锚点、元信息、长文档目录、`npm run` 命令引用、`docs/README.md` 索引覆盖、行尾空白与协作基线文件。

### 所有权与复核节奏

默认维护者与代码所有者由 `.github/CODEOWNERS` 指定（当前为 `@ziangdotz`）。专题内容由对应变更推动复核：

| 范围 | 维护责任 | 强制同步时机 | 常规复核 |
| --- | --- | --- | --- |
| 架构、目录标准、ADR | 维护者 | 模块边界、构建 / 部署链路、目录或公共 URL 变更时 | 每季度 |
| 设计系统、质量与可访问性 | 前端 / 设计维护者 | token、组件、响应式或测试契约变更时 | 每季度 |
| 内容模型与快照契约 | 内容作者 / 维护者 | front matter、模板、Markdown 或快照字段变更时 | 每内容发布周期 |
| 运维、安全与协作流程 | 维护者 | 工作流、权限、本地服务或安全边界变更时 | 每季度或事故后 |
| 术语表、变更记录与文档索引 | 文档维护者 | 新增 / 重命名文档、用户可见行为变化时 | 每次发版 |
