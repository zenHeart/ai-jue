# ADR-0017：Artifact 所有权在 Core 执行前强制执行

> 状态：Accepted
> 日期：2026-12-02

## 背景

`ownership` 此前只做结构校验，Core 不消费 `full`、`managed-block`、`merged-keys` 的边界，Adapter 可覆盖用户内容。

## 决策

- `managed-block` 通过 canonical 原地替换校验，区块外空白、移位和 orphan 变化均阻塞。
- `merged-keys` 必须声明 `ownedKeys`；缺少、未授权键变更、创建或删除均阻塞。
- 非 `full` 所有权拒绝所有 symlink 路径段、目录、特殊文件和非 UTF-8 文本。
- 所有权校验先于幂等捷径，batch 预检保持零写入。
- 内置 Adapter 与 mapping 全部迁移到 `ownedKeys`。

## 兼容性

这是对第三方 Extension 的运行时合同收紧：已有 `merged-keys` Adapter 必须补充 `ownedKeys`，缺失时从原写入行为变为 `blocked-conflict`（退出码 3）。`full` 合同不变。
