# Agent 快速路径

已有 Agent 配置、想迁移到另一个 Agent？从[安装并初始化](#_1-安装并初始化)开始。空白项目想直接使用官方 Skill？按下面的步骤选择一个目标即可。

## 在空白项目加载四个 Skill {#four-skills}

在空目录用 Bash 或 zsh 运行。把第一行的 `codex` 换成表中目标，只安装自己使用的 Adapter。已有 `package.json` 时跳过 `npm init -y`。

```bash
target=codex
npm init -y
npm install -D ai-jue jue-preset-base@1.3.0 "ai-jue-adapter-$target"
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

**从 Cursor CLI 迁移。** Jue 的终端使用入口已改为 Grok Build 2.x。上方安装命令仍选 `target=cursor`，已发布的 Adapter 会生成 Grok 读取的目录。先用 `grok --version` 确认显示 `[unified]`，仅在可信项目中使用 `--trust`。[官方迁移指南](https://docs.grok.com/build/whats-new)（核验于 2026-12-12）。

**Grok 已登录，为什么还看不到技能菜单？** 在项目根目录运行 `grok whoami --format json` 检查 `isAuthenticated`，然后启动 `grok --trust`。本次 2.0.15 实测中，该字段已为 `true`，交互界面随后显示 **Unify your accounts**，要求当前旧版订阅账号切换到统一 X 订阅方案。遇到此页面时，由账号持有人决定是否迁移。四项已通过上表的原生清单验证，登录后的菜单显示和逐项调用仍待核验。

**给 OpenClaw 指定测试项目。** 在刚执行 `apply` 的目录运行，选择一个未使用的 profile 名。这会把该 profile 的 workspace 指向当前项目。

```bash
openclaw --profile jue-skills-test config set agents.defaults.workspace "$PWD"
openclaw --profile jue-skills-test skills list --json
```

如果清单缺项，先运行 `npm ls jue-preset-base` 核对版本，然后检查 Agent 打开的项目、OpenClaw 的 `workspaceDir` 或 Hermes 的 `HERMES_HOME`。技能可见后，可从[按任务选择 Skill](./presets.md)挑选第一项工作。以上验证覆盖技能发现与读取；同步操作还需提供具体的来源和目标。

## 覆盖范围

| Agent | 默认 Artifact | 用户空间写入范围 | 原生确认结果 |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | 已声明的 context、Skills、MCP 等能力 | Plugin 可运行 `claude plugin validate --strict`；project 结果为 `unconfirmed` |
| Codex | project / Plugin | context、Skills、MCP；rules、commands、MCP 可能降级 | Plugin 有安装清单确认；project 与 user 结果为 `unconfirmed` |
| Cursor 兼容布局（`cursor`） | project / Plugin | Skills、MCP | 无官方 headless 校验，结果为 `unconfirmed`，Plugin 另有结构证据 |
| OpenClaw | workspace / compatible-bundle | user workspace 的 context、Skills、hooks | 有隔离 profile 的 `openclaw config validate` 路径 |
| Hermes | workspace / skill-plugin | `.hermes` 中的 context、Skills、MCP、cron | 有 `tirith config validate` 时确认，否则为 `unconfirmed` |
| Antigravity / Agy | project / Plugin | `~/.gemini/AGENTS.md`、`~/.gemini/config/` 中的技能、规则和配置 | Plugin 使用 `agy plugin validate --strict --json`；project 返回 `unconfirmed` |

## 1. 安装并初始化

在项目根目录只安装来源和目标。本例把 Claude Code 资产迁到 Agy。目标是 Codex、Grok Build、OpenClaw 或 Hermes 时，把包名和目标参数中的 `antigravity` 换成 `codex`、`cursor`、`openclaw` 或 `hermes`。

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-antigravity
```

从已有 Claude Code 项目资产开始时，先生成配置预览：

```bash
npx jue init --from claude --adapter antigravity --dry-run --yes
```

预览显示 0 个文件时，先核对项目根目录和 [Claude 来源布局](./getting-started.md)。选一条稍后能在 Agy 中认出的规则，再继续。

确认预览后再落盘：

```bash
npx jue init --from claude --adapter antigravity --yes
```

`init --from` 当前读取项目根目录的来源 Artifact，并把 Canonical 来源写入项目的
`.ai/`。它不会直接扫描 Agent 用户目录。已有 `ai.config.*` 时，初始化不会覆盖配置，
请改用配置文件中的 `extensions` 与 `targets` 声明目标。

## 2. 逐个目标预览与应用

对每个目标先执行只读预览：

```bash
npx jue apply --adapter antigravity --dry-run
```

确认路径、冲突和降级提示后，再应用需要的目标：

```bash
npx jue apply --adapter antigravity
npx jue apply --adapter antigravity --check
```

`--skip-unsupported` 只处理 Adapter 能力表中明确标记为 `unsupported` 的
Canonical 能力。它不会绕过目标 scope、Artifact 类型、扩展信任或原生确认错误。
使用前应记录被跳过的能力名称和数量：

```bash
npx jue apply --adapter hermes --skip-unsupported
```

## 3. 用户空间路径

用户空间必须显式选择目标。推荐逐个目标执行，避免把某个目标不支持的能力带入整批
事务：

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

其余目标的用户空间只写入各自声明的能力子集：

```bash
npx jue apply --adapter codex --scope user --skip-unsupported --dry-run
npx jue apply --adapter cursor --scope user --skip-unsupported --dry-run
npx jue apply --adapter openclaw --scope user --skip-unsupported --dry-run
npx jue apply --adapter hermes --scope user --skip-unsupported --dry-run
npx jue apply --adapter antigravity --scope user --skip-unsupported --dry-run
```

OpenClaw 用户空间写入 `~/.openclaw/workspace/`，Hermes 用户空间写入 `~/.hermes/`。Antigravity 用户空间写入 `~/.gemini/config/`。
项目 scope 写入当前项目根目录对应的 workspace Artifact。先查看 dry-run，再决定
是否接受这些路径和能力降级。

## 4. 验证

完成 Agy 示例后，检查文件差异和项目诊断：

```bash
npx jue apply --adapter antigravity --check
npx jue inspect --diagnostics
```

`unconfirmed` 表示 Adapter 已执行写入，但目标没有可用的原生确认器，或当前机器缺少
确认命令。此时需要打开对应 Agent，让它实际读取一个生成的 Skill、规则或 workspace
文件。`failed` 表示确认或写入失败，必须修复后重试。

各目标的详细路径、Artifact 结构和原生命令见[Agent 支持画像](../agents/)。
