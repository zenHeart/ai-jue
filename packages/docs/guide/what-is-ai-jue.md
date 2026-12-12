# 什么是 Jue？

Jue 把散落在不同 Agent 中的规则、命令、技能和配置沉淀为一份可复用资产，再适配到
Claude Code、Codex、Grok Build、OpenClaw 或 Hermes。你维护一份来源，Jue 负责校验、
转换和生成目标原生文件。

## 三个真实场景

1. **适配到新 Agent**：从现有 `.claude/` 抽离资产，生成 Codex 配置。
2. **提升到用户空间**：把同一份资产写入多个 Agent 的用户目录，跨项目复用。
3. **跨设备恢复**：把来源和 lock 提交到 Git，在新设备用 `--frozen` 重建。

```text
现有 Agent 资产 / .ai / Preset
              ↓
           Jue
              ↓
   目标 Agent 的原生产物
```

## 从哪里开始

- 直接完成任务：[复制一段 Prompt](./start-with-a-prompt.md)，无需安装。
- 已有项目资产：[快速上手](./getting-started.md)，抽离并适配到新 Agent。
- 跨项目复用：[提升到用户空间](./user-scope-and-reuse.md)。
- 换设备：[跨设备同步](./cross-device-sync.md)。
- 安装内置工作流：[官方预设](./presets.md)。

## 最小概念

- **Capability**：一个可复用能力，例如 Skill、Rule 或 MCP server。
- **Preset**：一组可版本化、组合和分发的能力。
- **Adapter**：把统一能力转换为一个 Agent 原生格式的边界。
- **Artifact**：目标 Agent 实际消费的配置、Plugin、Bundle 或目录。

完整合同见[术语表](../reference/glossary.md)与[Jue MVP](../specs/jue-mvp.md)。
