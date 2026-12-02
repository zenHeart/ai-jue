# ADR-0004：Hook Windows 字段统一为 commandWindows

> 状态：Accepted
> 日期：2026-12-02

## 背景

Canonical Hook schema 与 Codex Adapter 使用 `commandWindows`，Claude Adapter 和 Agent 文档使用 `scriptWindows`。同一平台分流语义存在两个字段名，导致配置、验证和文档漂移。

## 决策

- Canonical Hook 的唯一 Windows 字段为 `commandWindows`。
- Claude Adapter 在 Windows 投影时读取 `commandWindows`，写入 Claude 原生 `command`。
- Codex 继续完整往返原生 `command` 与 `commandWindows`。
- `scriptWindows` 仅作为输入兼容别名，经内部归一化 schema 转为 `commandWindows`。
- 两个字段同时提供且值不同时明确失败；值相同时接受并归一。
- 公开 `HookObjectSchema` 保持 ZodObject 形态，避免破坏 `.shape`/`.extend()` 等组合 API。

## 删除条件

下一主版本移除 `scriptWindows` 输入别名。迁移说明只保留在 ADR 和发布说明，不在稳定 Agent 文档中并行描述两个字段。
