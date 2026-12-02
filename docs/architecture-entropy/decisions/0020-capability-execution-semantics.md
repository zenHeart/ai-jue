# ADR-0020：unsupported 阻塞，degraded 结构化降级

> 状态：Accepted
> 日期：2026-12-02

## 背景

Capability 支持级别此前只产生文本警告，`unsupported` 与 `degraded` 都会继续写入，导致目标静默丢失能力。

## 决策

- Canonical 中非空能力声明为 `unsupported` 时，在 `adapter.write()` 前抛出 `UnsupportedCapabilityError`，退出码 2。
- apply、dry-run、check 与多目标流程保持一致；事务预检保证零写入。
- `degraded` 能力继续部分转换，但警告进入 `PreparedCoreAdapter.capabilityWarnings` 结构化结果，并在写入前输出。
- 多目标退出码聚合中，unsupported 的 2 优先于 pending 的 3；返回值与 `process.exitCode` 一致。

## 结果

能力矩阵成为执行合同，不再只是警告装饰；第三方 Adapter 的降级结果可被机器断言。
