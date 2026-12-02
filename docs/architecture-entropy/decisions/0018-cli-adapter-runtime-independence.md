# ADR-0018：CLI 运行时独立于具体 Adapter

> 状态：Accepted
> 日期：2026-12-02

## 背景

`ai-jue` 的 `dependencies` 包含 `ai-jue-adapter-codex`，使 CLI 发布包强制携带一个具体 Agent，并制造不必要的构建顺序耦合。

## 决策

- 删除 CLI 对 Codex Adapter 的运行时依赖。
- CLI 只通过动态发现和受信加载使用 Extension。
- Release contract 同时禁止 `dependencies` 与 `optionalDependencies` 包含 `ai-jue-adapter-*`。
- 构建图收敛为 `ai-jue#build -> ai-jue-core#build`。

## 结果

CLI 发布包不再捆绑 Adapter；官方与第三方 Adapter 使用同一加载路径。
