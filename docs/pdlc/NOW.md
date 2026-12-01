---
mode: hot
product_kind: software
intent_status: accepted
phase: iterating
vcs: git
branch: main
slice_id: issue-33-rfc-0004-link-pattern
scale: patch
slice_gate: done
health: ok
user_accepted:
skipped_gates: spec_ok,plan_ok (patch slice; continuous completion authorization)
---
# NOW

本隔离单元当前刀。WIP=1。

## Intent

项目层 Skill 目录的符号链接模式由 `jue inspect --diagnostics` 只读报告。

## Spec

见 RFC-0004。

## Plan

1. RFC-0004 Implemented，#33 已关。
2. RFC-0006 Proposed，#31 挂起至 Accepted。
3. #8 已完成仓内实现与官方 schema 核验，远端关闭待人工审查。
4. #40 已完成仓内实现与回归覆盖，远端关闭待人工审查。
5. RFC-0007 已接受，Hermes cron 已迁移到 `tools.hermes.cron` target-private 配置。
6. #22 已完成 Codex/Cursor 的用户级 MCP 映射与合同测试，Kimi/Grok/OpenCode/Agy
   仍等待官方能力发现和原生确认证据；#30 仍等待 Antigravity 原生确认，#41 仍
   等待跨仓合同。

## Deferred-MPF

- RFC-0004 方案 C。
- RFC-0006 实现。
- #22 其余目标的原生能力发现与确认、#30 原生确认证据与 #41 跨仓合同。

## Open questions

- #22 其余目标、#30 与 #41 的官方能力和原生确认证据何时齐备。
