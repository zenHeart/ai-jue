# Agent 快速路径

本页把六个内置 Adapter 的最小可操作路径放在一起。统一流程是安装 Adapter、抽离
来源资产、预览目标变更、正式应用、运行检查，再让目标 Agent 实际读取一个生成的
Skill 或规则。

## 覆盖范围

| Agent | 默认 Artifact | 用户空间写入范围 | 原生确认结果 |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | 已声明的 context、Skills、MCP 等能力 | Plugin 可运行 `claude plugin validate --strict`；project 结果为 `unconfirmed` |
| Codex | project / Plugin | context、Skills、MCP；rules、commands、MCP 可能降级 | Plugin 有安装清单确认；project 与 user 结果为 `unconfirmed` |
| Cursor | project / Plugin | Skills、MCP | 无官方 headless 校验，结果为 `unconfirmed`，Plugin 另有结构证据 |
| OpenClaw | workspace / compatible-bundle | user workspace 的 context、Skills、hooks | 有隔离 profile 的 `openclaw config validate` 路径 |
| Hermes | workspace / skill-plugin | `.hermes` 中的 context、Skills、MCP、cron | 有 `tirith config validate` 时确认，否则为 `unconfirmed` |
| Antigravity / Agy | project / Plugin | `.agents/`、`AGENTS.md`、Skills、Rules、Agents、Hooks、MCP | Plugin 使用 `agy plugin validate --strict --json`；project 返回 `unconfirmed` |

## 1. 安装并初始化

在项目根目录安装需要的 Adapter。下面的命令覆盖六个当前内置目标：

```bash
npm install -D ai-jue jue-preset-base \
  ai-jue-adapter-claude ai-jue-adapter-codex ai-jue-adapter-cursor \
  ai-jue-adapter-openclaw ai-jue-adapter-hermes ai-jue-adapter-antigravity
```

从已有 Claude Code 项目资产开始时，先生成配置预览：

```bash
npx jue init --from claude \
  --adapter codex --adapter cursor --adapter openclaw --adapter hermes --adapter antigravity \
  --dry-run --yes
```

确认预览后再落盘：

```bash
npx jue init --from claude \
  --adapter codex --adapter cursor --adapter openclaw --adapter hermes --adapter antigravity \
  --yes
```

`init --from` 当前读取项目根目录的来源 Artifact，并把 Canonical 来源写入项目的
`.ai/`。它不会直接扫描 Agent 用户目录。已有 `ai.config.*` 时，初始化不会覆盖配置，
请改用配置文件中的 `extensions` 与 `targets` 声明目标。

## 2. 逐个目标预览与应用

对每个目标先执行只读预览：

```bash
npx jue apply --adapter claude --dry-run
npx jue apply --adapter codex --dry-run
npx jue apply --adapter cursor --dry-run
npx jue apply --adapter openclaw --dry-run
npx jue apply --adapter hermes --dry-run
npx jue apply --adapter antigravity --dry-run
```

确认路径、冲突和降级提示后，再应用需要的目标：

```bash
npx jue apply --adapter codex
npx jue apply --adapter cursor
npx jue apply --adapter openclaw
npx jue apply --adapter hermes
npx jue apply --adapter antigravity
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

每次正式应用后运行：

```bash
npx jue apply --adapter <target> --check
npx jue inspect --diagnostics
```

`unconfirmed` 表示 Adapter 已执行写入，但目标没有可用的原生确认器，或当前机器缺少
确认命令。此时需要打开对应 Agent，让它实际读取一个生成的 Skill、规则或 workspace
文件。`failed` 表示确认或写入失败，必须修复后重试。

各目标的详细路径、Artifact 结构和原生命令见[Agent 支持画像](../agents/)。
