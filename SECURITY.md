# 安全策略

## 支持的版本

本站为持续部署的静态站点，只有默认分支 `main` 的最新部署被视为受支持版本。历史提交不单独维护安全修复。GitHub Actions 版本由 `.github/dependabot.yml` 按月检查，更新 PR 必须通过 CI 与 [CODEOWNERS](.github/CODEOWNERS) 评审后合并。

## 报告漏洞

请**不要**在公开 issue、PR 或讨论区披露漏洞细节。

优先通过 GitHub 仓库的 **Security → Report a vulnerability** 私密提交报告；`.github/ISSUE_TEMPLATE/config.yml` 也指向该私密入口。如果该功能不可用，请直接联系仓库维护者（见 GitHub 个人主页）。报告中请尽量包含：

- 受影响的页面 / 文件 / 工作流或脚本；
- 复现步骤与影响范围；
- 是否涉及本地预览服务、第三方资源、Actions 权限或数据快照；
- 建议修复方式（如有）。

## 范围

在范围内：

- 站点运行时资源、隐私边界与第三方请求；
- `scripts/serve.cjs` 本地预览服务与 `POST /__refresh` 的安全校验；
- `.github/workflows/` 的权限、触发条件与发布链路；
- 快照抓取脚本对异常数据的处理；
- 内容渲染中的 HTML / 转义边界，以及 `page.html` 的受信任作者 HTML 约束。

不在范围内：

- GitHub Pages 平台自身漏洞（请报告给 GitHub）；
- 需要物理访问维护者设备或已泄露凭据才能利用的问题（请先按 [`docs/security.md`](docs/security.md) 处理凭据轮换）；
- 纯理论、无实际影响的最佳实践建议。

完整的安全模型、隐私边界、供应链与威胁模型见 [`docs/security.md`](docs/security.md)。
