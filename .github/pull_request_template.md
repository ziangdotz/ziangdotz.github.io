## 变更摘要

<!-- 说明改了什么、为什么改，以及用户可见影响。涉及界面改动请附桌面与 ≤480px 截图或说明已手动验证。 -->

## 检查清单

- [ ] 没有提交或手改生成产物（`pages/**/index.html`、`writing.html`、`explore.html`、`projects.html`、`sitemap.xml`、`feed.xml`、`_site/`）
- [ ] `npm run build` 通过
- [ ] `npm test` 通过（含文档链接、元信息、索引与治理基线检查）
- [ ] 改动生成器 / 内容时 `npm run check:sync` 通过
- [ ] 相关文档已同步（内容 / 设计系统 / 架构 / 质量 / 运维 / 术语表 / 文档地图）
- [ ] 面向访客或流程的变更已更新 `CHANGELOG.md` 的 `Unreleased`（仅内部重构 / 测试可按需省略）
- [ ] 需要手动浏览器验证的改动已按 `docs/quality.md` 检查（含 ≤480px、主题、键盘与无 JS 降级）
- [ ] 安全相关内容已按 `SECURITY.md` 处理，未在公开描述中披露细节
- [ ] 新增目录 / 文件位置符合 `docs/standards/repository.md`，必要时已新增或更新 ADR
- [ ] 已阅读并遵守 `CODE_OF_CONDUCT.md`

## 关联 Issue / ADR

<!-- 如有关联 issue、Issue 表单或 ADR，请在此链接。 -->
