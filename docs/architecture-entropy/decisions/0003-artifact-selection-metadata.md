# ADR-0003：Artifact 选择由 Adapter metadata 驱动

> 状态：Accepted
> 日期：2026-12-02

## 背景

`artifact-kind.ts` 同时维护一套按 Claude、Codex、Cursor、OpenClaw、Hermes 分叉的默认 Artifact、别名和支持集合表。各 Adapter 已经通过 metadata 声明同一事实，形成双事实源。

## 决策

- Artifact 默认值、别名和支持集合只从 `Adapter.metadata` 读取。
- 删除 CLI 中所有具体 Agent 的 Artifact fallback 表。
- 外部 Adapter 省略 metadata 时，仅保留通用 `project` 默认值，并接受 `project` 与 `auto`。
- 目标专用默认值和别名必须由 Adapter metadata 声明。
- 测试直接使用五个内置 Adapter 的真实默认导出，防止 metadata 与 CLI 链路漂移。

## 结果

新增 Agent 不再需要修改 CLI 的 Artifact 类型表。CLI 只消费已验证的 Adapter 对象，具体目标知识回到 Adapter 内部。
