# ai-jue-adapter-codex

将解析后的 ai-jue Canonical 配置生成为项目级 Codex 资产。

- 上下文和规则写入根目录 `AGENTS.md` 的 AI-JUE 托管块。
- 项目技能写入 `.agents/skills/`，项目命令用 `$jue-command-<id>` 显式调用。规则适用范围以文本表达，原生读回得到指令和技能。
- 自定义 Agent 写入 `.codex/agents/`。
- 项目从 `.codex/config.toml` 读取 MCP，用户范围支持写入。
- Hooks 统一写入 `.codex/hooks.json`，不会同时写入 TOML。Canonical
  的字符串或 `{ script, matcher, tools, timeout, statusMessage }` 会转换为
  Codex 原生的事件数组、matcher group 和 `{ type: "command", command }`
  handler；`async` 没有 Codex 对等语义，会被明确忽略。缺少非空
  `script` 的条目会终止生成，不会写出无效配置。

用户范围支持指令、技能和 MCP。

使用 `--scope user` 时，Jue 按名称更新 `~/.codex/config.toml` 中的 [MCP 服务](https://developers.openai.com/codex/mcp/)。每项定义完整替换同名服务，保留其他服务。先用 `--dry-run` 预览，核对名称后再应用。（2026-12-22 核对）

要保留服务配置并暂停使用，在 Jue 的 `mcp.servers` 对应项中设置 `disabled: true`。使用 `ai-jue-adapter-codex` 3.1.5 或更高版本重新应用后，TOML 中应为 `enabled = false`。恢复时设置 `disabled: false` 并重新应用。在本机用 `codex mcp list --json` 核对该服务的 `enabled` 值，完整输出可能含私有配置。此检查只验证 Codex 识别的状态，工具调用需另行验证。

项目 Hooks 属于可执行代码。Codex 会对项目 Hooks 执行信任审查；生成
配置不代表用户已经授权执行，用户仍须在 Codex 中检查并信任命令。
