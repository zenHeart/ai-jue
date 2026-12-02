# ADR-0010：Markdown frontmatter 统一解析

> 状态：Accepted
> 日期：2026-12-02

## 背景

Core Adapter mapping、CLI Preset loader、Cursor rules、Hermes skills 和 OpenClaw hooks 各自实现 Markdown frontmatter 解析。BOM、CRLF、空文档、非法 YAML 和根类型行为不一致，部分路径还会回显源内容。

## 决策

- `ai-jue-core` 的 `parseFrontmatter()` 是唯一 Markdown frontmatter 解析入口。
- 解析器归一化 BOM/CRLF，保留正文空白，拒绝非法 YAML 和非 mapping 根节点。
- 用户可见 YAML 错误只包含通用类型与数字位置，不携带源内容。
- Adapter mapping 自行执行正文 trim；Preset loader 保留原始正文空白。
- Cursor、Hermes、OpenClaw 的手写解析全部迁移并删除。
- `splitFrontmatter()` 保留为低层字符串工具，供纯文本证据检查使用。

## 结果

所有 Markdown 能力读取路径共享同一合同，新增 Adapter 不再复制解析逻辑。
