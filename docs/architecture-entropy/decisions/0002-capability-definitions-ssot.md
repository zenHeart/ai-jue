# ADR-0002：Capability 定义单一事实源

> 状态：Accepted
> 日期：2026-12-02

## 背景

六类内置 Capability 的 singular type、plural Canonical section、警告顺序和文档键分别定义在 `capability-ref.ts`、`extension-host.ts`、`canonical-document.ts`、`config.ts` 与 `core-apply.ts`。任何新增或重命名都需要同步多处，已经出现漂移风险。

## 决策

- `packages/ai-jue-core/src/capability-types.ts` 是内置 Capability 的唯一定义表。
- `CapabilityRef.type`、Canonical section、Adapter capability matrix 顺序和 Canonical document keys 全部从该表派生。
- CLI 的 CapabilityRef 校验、loader 索引和格式迁移类型必须复用 Core 导出，不得再手写六类联合。
- Canonical Zod shape 通过 `satisfies Record<CanonicalDocumentKey, z.ZodType>` 与定义表建立编译期完整性约束。
- loader 表使用 `Record<BuiltinCapabilityType, CapabilityLoader>`，新增内置类型时编译器强制补齐。

## 结果

新增或修改内置 Capability 只需要修改定义表及对应 schema/loader 实现。公开类型 `BuiltinCapabilityType` 与 `CanonicalCapabilityType` 保持原导出位置兼容。
