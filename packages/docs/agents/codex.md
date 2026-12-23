# Codex

项目规则进入 `AGENTS.md` 托管块。路径模式和 `alwaysApply` 作为说明随规则一起写入，由 Codex 阅读指令时判断适用范围。项目命令生成显式调用的技能 `$jue-command-<id>`。例如，仓库自举后可调用 `$jue-command-repo-governance`。技能与命令生成的名称冲突时会阻止该转换。项目与个人目录中的同名技能请[分别核对来源](../guide/agent-quickstarts.md#which-copy)。原生读回得到指令和技能。由于原生表达与来源不同，两种映射均标记为 `degraded`。

参阅[项目指令](https://developers.openai.com/codex/guides/agents-md/)和[技能调用策略](https://developers.openai.com/codex/skills/)（2026-12-21 核对）。

> 官方依据：[Codex Customization](https://developers.openai.com/codex/concepts/customization)、
> [Codex Plugins](https://developers.openai.com/codex/plugins/build) 与
> [Docs MCP](https://developers.openai.com/learn/docs-mcp)。MCP project/user
> 路径与 HTTP 配置核验于 2026-11-29。

## 1. 官方能力表面

Codex 使用 `AGENTS.md`、skills、custom agents、MCP、hooks 与项目
`.codex/config.toml` 等表面。Codex Plugin 是可安装 Bundle，可组合 skills、
commands、tools、MCP config、hooks、assets、apps 和 marketplace metadata。

## 2. 理想 Jue 映射

| Canonical / Adapter 职责 | Codex |
| --- | --- |
| `context.global` / `rules` | `AGENTS.md` |
| `skills` / `commands` | `.agents/skills/*/SKILL.md` |
| `agents` | `.codex/agents/*.toml` |
| `hooks` | `.codex/hooks.json` 或单一规范配置表达 |
| `mcp.servers` | 项目读取 `.codex/config.toml`，写入提示 `degraded`。用户级读写 `~/.codex/config.toml`，插件读写 `.mcp.json` |
| target-specific settings | `tools.codex` |
| Artifact | project-native config 或 Codex Plugin（`.codex-plugin/plugin.json`） |
| Confirm | Plugin：真实 `codex plugin marketplace add`+`plugin add`+`plugin list --json`（隔离 `CODEX_HOME`）；project/user：无对应原生校验工具，如实返回 `unconfirmed` |

`scope: "user"` 支持 `~/.codex/AGENTS.md`、`~/.agents/skills/` 与
`~/.codex/config.toml` 的 MCP 配置。`commands`、`agents` 与 `hooks` 在写入前
显式失败，避免把未核验的 project 语义投影到用户根。

使用 `--scope user` 时，Jue 按名称更新 `~/.codex/config.toml` 中的 [MCP 服务](https://developers.openai.com/codex/mcp/)。每项定义完整替换同名服务，保留其他服务。先用 `--dry-run` 预览，核对名称后再应用。（2026-12-22 核对）

要保留服务配置并暂停使用，在 Jue 的 `mcp.servers` 对应项中设置 `disabled: true`。使用 `ai-jue-adapter-codex` 3.2.0 或更高版本重新应用后，TOML 中应为 `enabled = false`。恢复时设置 `disabled: false` 并重新应用。在本机用 `codex mcp list --json` 核对该服务的 `enabled` 值，完整输出可能含私有配置。此检查只验证 Codex 识别的状态，工具调用需另行验证。

## 3. 转换边界

为团队预设生成插件时，在 `tools.codex.pluginManifest` 中填写 `name` 和 `version`。确认输出目录后，核对 `.codex-plugin/plugin.json`。共享插件配置优先采用显式声明的 Claude 名称，其次是 Codex 名称，最后才从第一个预设推导。

- `AGENTS.md` 的层级作用域必须保留，不能压平成无范围文本。
- Codex Plugin 中的 app、tool runtime、marketplace metadata 和授权状态不是
  Canonical Capability，进入 未由 Jue 管理的目标原生字段 或 Artifact 生成。
- 同一层同时存在多种 hook 表达时必须选择单一托管表示，不能重复注册。
- Hook 可使用 `script` 与 `commandWindows` 表达平台分流；Codex 原生字段 `command` 与
  `commandWindows` 会完整往返。Windows 预览会检查所选命令的 POSIX 内联环境变量前缀，按事件提示风险并隐藏命令内容。

## 4. 当前差距

| 层级 | 状态 | 缺口 |
| --- | --- | --- |
| Read | Implemented | `packages/ai-jue-adapter-codex/src/read.ts` |
| Write | Implemented | `packages/ai-jue-adapter-codex/src/write.ts`，经 Core 执行器驱动，`jue apply --adapter codex --dry-run/--check` 实测通过 |
| Artifact | Implemented | project 与 Plugin（`.codex-plugin/plugin.json`）两种已实现 |
| Confirm | Implemented | Plugin 通过 Codex CLI 在临时 `CODEX_HOME` 中确认安装和启用。项目和用户配置返回 `unconfirmed`。 |

在仓库根目录完成 `npm run build` 后，运行 `node scripts/verify-codex-native.js`。脚本先回读项目的 `AGENTS.md`，再生成独立的测试插件，通过 `codex plugin marketplace add` 和 `codex plugin add` 在隔离环境中安装。只有 `codex plugin list --json` 返回该插件且 `installed` 与 `enabled` 均为 `true` 才通过。找不到 Codex CLI 时，脚本以非零状态退出。要核对具体技能的加载，请在目标项目的新会话中检查技能列表。
