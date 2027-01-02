# Agent 支持画像

本目录分别记录目标 Agent 的官方能力表面、Jue 理想映射与当前实现状态。它不重新
定义 [Canonical](../specs/canonical-model.md) 或
[Extension](../architecture/index.md) 协议。

## 一份预设在各端生成什么？ {#outputs}

用[团队交接预设](../guide/creating-a-preset.md)对照项目文件。OpenClaw 与 Hermes 使用工作区输出。表中路径表示 Jue 的生成结果，客户端加载、事件触发和服务连通要分别验证。

### 项目能力支持矩阵 {#matrix}

每格并列 Adapter 声明和应用、检查后含有该示例内容的文件。**支持**要求存在匹配输出，**降级**可能转换或省略，**不支持**会让整批以退出码 2 停止。指令单独验证。Hermes 在接受缺项后使用 `--skip-unsupported`，并[核对服务字段](./hermes.md#mcp)。

<!-- adapter-matrix:start -->
| Agent | Artifact | 指令 | 规则 | 命令 | 技能 | 子 Agent | Hook | MCP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Code | project | `CLAUDE.md` | 支持<br>`.claude/rules/evidence.md` | 支持<br>`.claude/commands/handoff.md` | 支持<br>`.claude/skills/review/references/team.md` | 支持<br>`.claude/agents/verifier.md` | 支持<br>`.claude/settings.json` | 支持<br>`.mcp.json` |
| Codex | project | `AGENTS.md` | 降级<br>`AGENTS.md` | 降级<br>`.agents/skills/jue-command-handoff/SKILL.md` | 支持<br>`.agents/skills/review/references/team.md` | 支持<br>`.codex/agents/verifier.toml` | 支持<br>`.codex/hooks.json` | 降级<br>省略 |
| grok | project | 不支持 | 不支持 | 不支持 | 支持<br>`.agents/skills/review/references/team.md` | 不支持 | 不支持 | 不支持 |
| Hermes | workspace | `MEMORY.md` | 不支持 | 降级<br>省略 | 支持<br>`skills/general/review/references/team.md` | 降级<br>省略 | 不支持 | 支持<br>`config.yaml` |
| OpenClaw | workspace | `AGENTS.md` | 降级<br>省略 | 降级<br>省略 | 支持<br>`skills/review/references/team.md` | 降级<br>省略 | 支持<br>`hooks/SessionStart/handler.js` | 降级<br>省略 |
| Antigravity / Agy | project | `AGENTS.md` | 支持<br>`.agents/rules/evidence.md` | 降级<br>`.agents/skills/handoff/SKILL.md` | 支持<br>`.agents/skills/review/references/team.md` | 支持<br>`.agents/agents/verifier.md` | 支持<br>`.agents/hooks.json` | 支持<br>`.agents/mcp_config.json` |
| WorkBuddy | project | `.codebuddy/CODEBUDDY.md` | 支持<br>`.codebuddy/rules/evidence.md` | 支持<br>`.workbuddy/commands/handoff.md` | 支持<br>`.workbuddy/skills/review/references/team.md` | 支持<br>`.workbuddy/agents/verifier.md` | 降级<br>`.workbuddy/settings.json` | 降级<br>`.mcp.json` |
<!-- adapter-matrix:end -->

### 操作证据

写入已观察仅表示项目应用和检查后出现匹配文件，不代表原生调用或语义往返。省略表示降级样本未产生匹配文件。不适用仅指本样本中不支持的写入。读取与往返仅表示样本级证据：针对默认项目或工作区 Artifact 重新运行对应 Adapter 合同文件，两条等价性断言均须通过，并非全能力覆盖。缺少合同套件时标记未验证；必要断言失败、跳过、缺失或重复时生成失败。退役与恢复仅表示现有 CLI 项目样本通过：Claude Code 的命令、具名 MCP 服务、子 Agent、规则、Hook，以及 WorkBuddy 的命令与具名 MCP 服务。不代表共享资产退役权限或原生消费；其他 Adapter 与原生消费仍标记未验证。

<!-- adapter-evidence:start -->
| Agent | Artifact | 读取 | 写入（文件） | 往返 | 退役 | 恢复 | 原生消费 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Code | project | 样本已验证 | 已观察: 指令, 规则, 命令, 技能, 子 Agent, Hook, MCP | 样本已验证 | 样本已验证 | 样本已验证 | 未验证 |
| Codex | project | 样本已验证 | 已观察: 指令, 规则, 命令, 技能, 子 Agent, Hook<br>省略: MCP | 样本已验证 | 未验证 | 未验证 | 未验证 |
| grok | project | 样本已验证 | 已观察: 技能<br>不适用: 指令, 规则, 命令, 子 Agent, Hook, MCP | 样本已验证 | 未验证 | 未验证 | 未验证 |
| Hermes | workspace | 样本已验证 | 已观察: 指令, 技能, MCP<br>省略: 命令, 子 Agent<br>不适用: 规则, Hook | 样本已验证 | 未验证 | 未验证 | 未验证 |
| OpenClaw | workspace | 样本已验证 | 已观察: 指令, 技能, Hook<br>省略: 规则, 命令, 子 Agent, MCP | 样本已验证 | 未验证 | 未验证 | 未验证 |
| Antigravity / Agy | project | 样本已验证 | 已观察: 指令, 规则, 命令, 技能, 子 Agent, Hook, MCP | 样本已验证 | 未验证 | 未验证 | 未验证 |
| WorkBuddy | project | 样本已验证 | 已观察: 指令, 规则, 命令, 技能, 子 Agent, Hook, MCP | 样本已验证 | 样本已验证 | 样本已验证 | 未验证 |
<!-- adapter-evidence:end -->

[Codex 规则与命令](../guide/local-preset-development.md)会变换形式。[WorkBuddy 桌面连接器](../guide/migration.md#workbuddy)需要用户作用域。[Grok Build](./grok.md) 与 Codex 共用技能目录。

### 如何确认 Agent 读到了交接预设？

在空项目中先省略示例 MCP 和 Hook，用新会话核对来源。以下是 2026-12-22 在 macOS 隔离目录的清单结果。清单只证明发现，调用后还要核对交接清单中的 `team marker`。

- **Claude Code 2.1.353** 的初始化清单包含项目命令 `handoff`、技能 `review` 和子 Agent `verifier`。
- **Codex 0.179.0** 的 `skills/list` 返回项目级 `review` 和 `jue-command-handoff`。检查两者的来源都在当前项目的 `.agents/skills/`。
- **Agy 1.6.2** 在已检查的项目根目录运行 `agy --add-dir . agents` 能列出 `verifier`。单独运行 `agy agents` 时，测试项目的这项为空，用户目录的同名项可以出现。用空白用户目录区分来源。
- **OpenClaw 2026.5.5** 在工作区运行 `openclaw skills list --json`，核对 `review` 来自 `openclaw-workspace`。另加示例 Hook 后，`openclaw hooks list --json` 找到 `SessionStart`，状态为 `disabled: true`。触发验证需另行授权。

## 统一成熟度

| 层级 | 含义 |
| --- | --- |
| Read | Agent 原生配置 → Canonical DSL |
| Write | Canonical DSL → Agent 原生表示 |
| Artifact | 生成并维护目标 Config / Plugin / Bundle |
| Confirm | 通过目标官方 CLI、解析器或真实读取路径验证；目标没有原生校验器时明确返回 `unconfirmed` |

状态统一使用：

- **Implemented**：已有代码、验证证据和明确的确认结果。确认结果可以是 `confirmed` 或 `unconfirmed`，两者含义见对应 Agent 画像。
- **Partial**：仅覆盖明确列出的子集。
- **Planned**：目标合同已定义，尚未实现。
- **Unsupported**：目标官方不支持或明确不纳入。
- **Unverified**：官方事实或运行态证据不足。

## 当前目标

| Agent | Read | Write | Artifact | Confirm |
| --- | --- | --- | --- | --- |
| [Claude Code](claude-code.md) | Implemented | Implemented | Implemented | Implemented |
| [Codex](codex.md) | Implemented | Implemented | Implemented | Implemented |
| [Grok Build (`grok`)](grok.md) | Partial | Partial | Partial | Unverified |
| [OpenClaw](openclaw.md) | Implemented | Implemented | Implemented | Implemented |
| [Hermes](hermes.md) | Implemented | Implemented | Implemented | Implemented |
| [Antigravity / Agy](antigravity.md) | Implemented | Implemented | Implemented | Implemented |

OpenClaw / Hermes 的 Artifact 覆盖 workspace 与可安装聚合形态
（`compatible-bundle` / thin `skill-plugin`）。各 Agent 的官方能力表面
与 Canonical 映射边界见对应画像表。
