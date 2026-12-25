# 参与贡献

感谢你关注 `ziangdotz.github.io`。本项目是零依赖静态站点，所有改进都应在本地可验证、文档与行为同步的前提下提交。

## 开始之前

- 开发流程、提交规范、完成定义与评审关注点：[`docs/contributing.md`](docs/contributing.md)
- 协作行为与报告渠道：[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)
- 仓库目录职责、商用级基线与文件放置：[`docs/standards/repository.md`](docs/standards/repository.md)
- 文档写作与索引规则：[`docs/standards/documentation.md`](docs/standards/documentation.md)
- 内容模型、front matter 与快照契约：[`docs/content.md`](docs/content.md)
- 设计系统与 UI 约束：[`docs/design-system.md`](docs/design-system.md)
- 统一术语：[`docs/glossary.md`](docs/glossary.md)

## 流程

1. 缺陷 / 改进请优先使用 `.github/ISSUE_TEMPLATE/` 对应表单；安全漏洞不要公开提交，按 [`SECURITY.md`](SECURITY.md) 私密披露。
2. 从最新 `main` 创建短分支，一次变更聚焦一个逻辑主题。
3. 本地验证：

```bash
npm run build
npm test
npm run check:sync   # 改动生成器 / 内容后
git diff --check
```

4. 面向访客的行为、流程或工程基线变化，同步 [`CHANGELOG.md`](CHANGELOG.md) 的 `Unreleased`；新增术语同步 [`docs/glossary.md`](docs/glossary.md)；新增 / 重命名文档同步 [`docs/README.md`](docs/README.md)。
5. 提交 PR 并填写 [`.github/pull_request_template.md`](.github/pull_request_template.md)，等待 CI（Node 20 / 22）与 [CODEOWNERS](.github/CODEOWNERS) 评审通过。参与协作即表示同意遵守 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。

## 不要提交

`pages/**/index.html`、`writing.html`、`explore.html`、`projects.html`、`sitemap.xml`、`feed.xml`、`_site/` 等生成物均由构建产生并已 gitignore；不要手改或提交它们。也请勿提交 `.env*`、凭据、临时抓取文件或任何个人数据。
