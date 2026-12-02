# ADR-0011：路径安全单一事实源

> 状态：Accepted
> 日期：2026-12-02

## 背景

Core Artifact、Support File、Capability Source 与 Adapter confirm 各自实现路径包含性和 symlink 校验。语义差异导致 dangling root、Windows 路径、Source 树内 symlink 和 Support File 词法路径出现边界缺口。

## 决策

- `ai-jue-core` 的 `path-safety.ts` 是唯一路径安全原语。
- 统一拒绝绝对路径、Windows 驱动/UNC 路径、traversal、dangling symlink 与 symlink escape。
- `rejectSymlinks` 模式在选择链和 Source 树内拒绝全部 symlink，保证 lock 可移植。
- Support File 只用原语校验，返回词法路径以保持 Artifact 相对路径稳定。
- Capability Source 继续使用 version 1 lock 哈希算法，避免无声破坏旧 lock。
- Adapter confirm 保留 regular-file 检查，包含性判断复用 `isWithinRoot`。

## 结果

路径安全规则在一处定义，三个写入/读取域和 confirm 层共享同一合同。
