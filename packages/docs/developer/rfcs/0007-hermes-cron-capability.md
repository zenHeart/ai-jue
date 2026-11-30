# RFC-0007：Hermes Cron Capability 边界

> 状态：Accepted
> 关联：[JUE-303 Hermes Adapter](https://github.com/zenHeart/ai-jue/issues/303)

## 背景

Hermes 将定时任务存储在 workspace 的 `cron/jobs.json`。任务包含调度表达式、
投递方式和启用状态，不能由 Rule、Command、Skill、Agent、Hook 或 MCP 的语义
完整表达。该数据属于 Hermes Adapter 的 target-private 配置，放在
`tools.hermes.cron`，不进入 Canonical DSL。

## 目标

1. 为 Hermes 定时任务定义可验证的 target-private 配置表达。
2. 保留 job 对象中的未知字段与输入中的完整任务集合。
3. 复用现有 Adapter、ArtifactChange、scope、dry-run、check 与回滚合同。

## 非目标

- 不改变六类稳定 Capability 的名称或语义。
- 不把调度器执行、联网投递或任务启停放入 `write()`。
- 不把 `cron` 宣布为稳定公共 Capability。

## 候选方案

1. **新增第七类原子 Capability**：为调度任务定义独立 schema 和 Adapter 映射。
2. **Hermes target-private 字段**：将任务留在 `tools.hermes`，由 Hermes Adapter
   解析和写回，不进入跨 Agent Canonical DSL。
3. **映射为现有 Capability**：复用 Hook 或 Command，无法表达 schedule、delivery
   和 job identity 的组合，放弃该方案。

## 决策

接受方案二。`tools.hermes.cron` 是 Hermes Adapter 的 target-private 字段，
由 workspace Artifact 的 `write()` 映射到 `cron/jobs.json`。`read()` 只返回六类
Canonical Capability 与 `context`，因此 Hermes 原生 cron 不会污染跨 Agent DSL。
skill-plugin 与其他非 workspace Artifact 明确拒绝 cron，避免静默丢弃。

## 安全与兼容

解析和写入必须拒绝字面量凭据、路径分隔符、控制字符和空 job identity，并在写入前保留
未托管字段。任务文件的生成不能被解释为任务已执行或已启用。

## 验收标准

- 中性 fixture 覆盖完整 job 写入、未知字段保留、幂等和失败回滚。
- `jue apply --dry-run` 与 `--check` 零写入，并显示 `cron/jobs.json` 的变更。
- 稳定文档和 Extension API 不把 `cron` 列为六类 Capability。

## 未决问题

1. 是否需要独立的原生确认路径来区分文件生成与任务启用。
