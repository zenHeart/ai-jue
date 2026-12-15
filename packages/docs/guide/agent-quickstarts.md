# 验证 Agent 找到了哪份技能

先用 `apply --check` 检查文件，再启动新会话核对技能路径，最后调用技能读取附件。这三个结果分别说明文件一致、技能可见和实际可用。

使用[入门示例](./getting-started.md)时，在 Codex 输入 `$`，选中项目 `.agents/skills/review/` 下的 `review`。在 Claude Code 输入 `/review`，核对 `.claude/skills/review/`。要求技能读出附件中的标记，应得到 `test marker`。

## 在空白项目加载四个 Skill {#four-skills}

在空目录用 Bash 或 zsh 运行。把第一行的 `codex` 换成表中目标，只安装自己使用的 Adapter。已有 `package.json` 时跳过 `npm init -y`。

```bash
target=codex
npm init -y
npm install -D ai-jue jue-preset-base "ai-jue-adapter-$target"
npx jue init --adapter "$target" --yes
npx jue apply --adapter "$target" --dry-run
npx jue apply --adapter "$target"
npx jue apply --adapter "$target" --check
```

预览中应能找到四份 `SKILL.md`。应用后，按下表在 Agent 自己的清单中查找 **`ai-jue`、`jue-extract`、`jue-sync-local`、`jue-sync-remote`**。其中 `--check` 检查生成文件是否与预期一致，原生清单验证 Agent 是否发现了技能。

| Agent（目标） | 如何查看 | 空白项目实测（2026-12-12） |
| --- | --- | --- |
| Codex（`codex`） | 在项目根目录运行 `codex`，输入 `$` 搜索技能。 | Codex CLI 0.175.0 的 `skills/list` 返回四项，均已启用，来源均为本项目的 `.agents/skills/`。 |
| Agy（`antigravity`） | 在项目根目录运行 `agy`，用 `/skills` 查看技能。 | Agy 1.5.27 的新 ACP 会话列出了四项。此 Adapter 也把预设的九个编码命令写入 `.agents/skills/`，因此项目里共有 13 项。 |
| Grok Build 2.x（`cursor`） | 在项目根目录运行 `grok --trust inspect --json`，在 `skills` 中查找四个名称。 | Grok Build 2.0.15 从本项目的 `.cursor/skills/` 列出了四项，均可调用（`userInvocable: true`），兼容状态均为 `enabled`。 |
| OpenClaw（`openclaw`） | 若项目已是当前 workspace，运行 `openclaw skills list --json`。首次测试可用下方独立 profile。 | OpenClaw 2026.5.5 列出了 `skills/` 下的四项，均为 `openclaw-workspace` 来源，且 `eligible` 为 `true`。 |
| Hermes（`hermes`） | 在专用测试项目根目录运行 `HERMES_HOME="$PWD" hermes skills list --enabled-only`。Hermes 可能在这里写入运行状态。 | 官方 v1.0.2 标签构建的 Hermes 列出了 `skills/general/` 下的四项，原生 `skill_view` 逐项读回的正文也与生成文件一致。 |

Grok Build 使用 `target=cursor`。仅在信任的项目中使用 `--trust`。

**给 OpenClaw 指定测试项目。** 在刚执行 `apply` 的目录运行，选择一个未使用的 profile 名。这会把该 profile 的 workspace 指向当前项目。

```bash
openclaw --profile jue-skills-test config set agents.defaults.workspace "$PWD"
openclaw --profile jue-skills-test skills list --json
```

如果清单缺项，先运行 `npm ls jue-preset-base` 核对版本，然后检查 Agent 打开的项目、OpenClaw 的 `workspaceDir` 或 Hermes 的 `HERMES_HOME`。技能可见后，可从[查看四个技能的用途](./presets.md#install-base)挑选第一项工作。以上验证覆盖技能发现与读取；同步操作还需提供具体的来源和目标。

## 覆盖范围

| Agent | 默认 Artifact | 用户空间写入范围 | 原生确认结果 |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | 已声明的 context、Skills、MCP 等能力 | Plugin 可运行 `claude plugin validate --strict`；project 结果为 `unconfirmed` |
| Codex | project / Plugin | context、Skills、MCP；rules、commands、MCP 可能降级 | Plugin 有安装清单确认；project 与 user 结果为 `unconfirmed` |
| Cursor 兼容布局（`cursor`） | project / Plugin | Skills、MCP | 无官方 headless 校验，结果为 `unconfirmed`，Plugin 另有结构证据 |
| OpenClaw | workspace / compatible-bundle | user workspace 的 context、Skills、hooks | 有隔离 profile 的 `openclaw config validate` 路径 |
| Hermes | workspace / skill-plugin | `.hermes` 中的 context、Skills、MCP、cron | 有 `tirith config validate` 时确认，否则为 `unconfirmed` |
| Antigravity / Agy | project / Plugin | `~/.gemini/AGENTS.md`、`~/.gemini/config/` 中的技能、规则和配置 | Plugin 使用 `agy plugin validate --strict --json`；project 返回 `unconfirmed` |

`unconfirmed` 表示仍需手工验证。遇到 `failed` 先解决报错。各目标目录与差异见 [Agent 支持范围](../agents/)。
