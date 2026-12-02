# ADR-0013：apply 与 inspect 共享 Adapter 上下文

> 状态：Accepted
> 日期：2026-12-02

## 背景

`apply` 与 `inspect` 各自组装 scope、artifactRoot、artifactKind、toolsConfig、pluginManifest 和 Artifact writer。inspect 因此无法诊断 compatible-bundle，显式 root 与委托解析目录也容易分叉。

## 决策

- `resolveAdapterWriteContext()` 是目标环境解析的唯一入口。
- apply 与 inspect 使用同一 scope、root、kind、tools、manifest、writer 和 language 合同。
- 委托 Writer 懒加载，Canonical 校验失败时不提前执行委托包。
- 显式 artifactRoot 与 baseDir 作为 resolver 输入，只解析一次。
- inspect 将自身 cwd 作为委托解析基准。

## 结果

诊断与真实写入保持同一上下文，compatible-bundle 等组合 Artifact 可被只读检查。
