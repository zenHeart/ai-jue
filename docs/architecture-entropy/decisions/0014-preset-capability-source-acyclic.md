# ADR-0014：Preset 与 Capability Source 无环依赖

> 状态：Accepted
> 日期：2026-12-02

## 背景

`preset.ts` 为合并 Extension 与锁静态依赖 Capability Source，同时动态导入其加载函数；`capability-source/index.ts` 又静态依赖 Preset 的叶子加载器。两者形成运行时循环。

## 决策

- `capability-source/contracts.ts` 持有类型、Extension 合并与 lock 读写校验。
- `capability-source/builtin-loaders.ts` 持有不依赖 Preset 的叶子加载器及文件解析辅助函数。
- `preset.ts` 静态依赖 Capability Source，并保留原有导出。
- Capability Source 只依赖 loaders 与 contracts。
- 添加覆盖 import、export、动态 import、require 与 import-equals 的源码依赖图循环测试。

## 结果

Preset 与 Capability Source 可独立加载，lock 格式、冻结校验和 Capability 加载语义保持不变。
