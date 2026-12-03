---
name: jue-extract
description: 把当前项目的 Agent 规则、命令、技能和配置抽离为可复用资产。当用户说“整理这个项目的 AI 资产”“把 Claude/Cursor/Codex 配置提取出来”“做成可复用预设”或“清理哪些内容适合共享”时使用。
---

# jue-extract 资产抽离

你把现有 Agent 资产整理成 Canonical 资产。转换与写入由 ai-jue CLI 和 Adapter 完成；你不要另写一套转换器。

## 边界

- 先盘点、脱敏和预览，得到用户确认后再写入。
- 凭据、会话、缓存、设备路径和 Agent 私有状态不得进入可复用资产。
- 不删除、提交、推送或发布，除非用户明确授权。
- 只报告实际运行过的命令和验证结果。

## 1. 确认来源与目标

用一句话复述目标，只询问会改变结果的问题：

- 来源 Adapter：`claude`、`cursor`、`codex`、`openclaw` 或 `hermes`；
- 是否包含团队私有规则；
- 输出到项目 `.ai/`，还是整理到目标 Preset 目录；
- 是否允许写入。

先确认 CLI 可用：

```bash
npx jue --version
```

## 2. 盘点与脱敏

读取项目中实际存在的原生资产，分类为：

- 可复用公共资产：跨项目规则、通用 Skill、Command、MCP 定义；
- 项目私有资产：仅当前仓库有效的路径、脚本和约束；
- 目标私有配置：保留在 `tools/<target>/`，不伪装成通用能力；
- 排除项：密钥、令牌、内部域名、绝对路径、会话标识和运行时缓存。

发现疑似凭据时不要打印其值。先替换为占位符或环境变量说明；无法安全清理的内容排除，并说明原因。

## 3. 生成预览

```bash
npx jue init --from <adapter> --dry-run --yes
```

向用户展示：

- 来源路径与资产类型；
- 将写入 `.ai/` 的文件；
- 被排除或保留在原目标的内容；
- 同名冲突和需要人工决定的事项。

如果用户选择目标 Preset 目录，先完成 `.ai/` 抽离，再把已审查内容按 Preset 的既有目录结构放置；不要创建额外 manifest。

## 4. 确认后落盘

```bash
npx jue init --from <adapter> --yes
npx jue inspect --diagnostics
```

检查 `.ai/`：

- `AGENTS.md` 只保留跨项目可复用的全局约定；
- `skills/<name>/SKILL.md` 的 `name` 使用小写 kebab-case，并与目录一致；
- `commands/`、`rules/`、`agents/` 中无绝对路径、本机用户名、内部域名、令牌或会话标识；
- 目标私有配置留在 `tools/<target>/`；
- 同名资产合并前展示差异，不静默覆盖。

## 5. 验证可复用性

如果用户给了目标 Adapter，生成只读预览：

```bash
npx jue apply --adapter <target> --dry-run
```

说明哪些能力会创建、更新、降级或跳过。不要用 `--skip-unsupported` 静默丢弃能力；需要跳过时先取得用户确认。

## 交付摘要

1. **结果**：抽出了哪些资产，原项目是否保持可用。
2. **来源**：读取了哪些路径，排除了哪些内容及原因。
3. **输出**：写入了哪些 `.ai/` 或 Preset 文件。
4. **验证**：实际运行的预览、diagnostics 和目标检查。
5. **风险**：冲突、未支持映射和需要人工复核的事项。
