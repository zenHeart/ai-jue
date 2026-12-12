# Grok Build 与 Cursor 兼容布局

终端用户使用 Grok Build 2.x，通过已发布的 `ai-jue-adapter-cursor` 生成兼容目录。参见[项目技能实测与验证步骤](../guide/agent-quickstarts.md#four-skills)。下表描述 Adapter 生成的 Cursor 格式产物。

> Jue 状态：Read、Write、Artifact（project 与 Plugin 两种）、Confirm 均为
> Implemented（`packages/ai-jue-adapter-cursor/`）。Plugin 无官方 headless
> 校验 CLI，`confirm()` 对 project 与 plugin 均返回 `unconfirmed`，plugin 附带
> 结构证据（诚实降级，非缺口）。`adapter-creator` 以
> `packages/ai-jue-adapter-cursor/src/capabilities/layout.ts` 为合同写出
> project/plugin 双布局。
>
> 官方依据：[Cursor Rules](https://docs.cursor.com/context/rules)、
> [Agent Skills](https://docs.cursor.com/context/skills)、
> [Subagents](https://docs.cursor.com/context/subagents)、
> [Hooks](https://docs.cursor.com/context/hooks)、
> [MCP](https://docs.cursor.com/context/mcp)、
> [Plugins](https://cursor.com/docs/plugins#creating-plugins)

## 1. 官方能力表面

### 1.1 Project（项目树）

根目录 `AGENTS.md`、`.cursor/rules/*.mdc`、`.cursor/commands/*.md`、
`.cursor/skills/<name>/SKILL.md`、`.cursor/agents/<name>.md`、
`.cursor/hooks.json`、`.cursor/mcp.json`，以及 `.cursor/settings.json`、
`.cursorignore`、`.cursorindexingignore`。

用户级 Skills 使用 `~/.cursor/skills/`，MCP 使用 `~/.cursor/mcp.json`。Adapter 在
`scope: "user"` 时写入这两类能力；`context.global`、`rules`、`commands`、`agents`、
`hooks` 与 target-private settings 在写入前显式失败。路径依据 Cursor Skills 与 MCP
官方文档核验于 2026-12-03。

### 1.2 Plugin（可分发 Bundle）

`.cursor-plugin/plugin.json` manifest 加根级 `rules/`、`skills/`、`agents/`、
`commands/`、`hooks/hooks.json`、`mcp.json`。多插件仓库还可通过
`.cursor-plugin/marketplace.json` 声明 owner、metadata 和 plugin source。
本地测试：
`~/.cursor/plugins/local/<name>` + Reload Window。

## 2. 理想 Jue 映射

| Canonical / Adapter 职责 | Project | Plugin |
| --- | --- | --- |
| manifest | — | `.cursor-plugin/plugin.json` |
| `context.global` | 根目录 `AGENTS.md`（managed block） | 不映射 |
| `rules` | `.cursor/rules/*.mdc` | `rules/*.mdc` |
| `commands` | `.cursor/commands/*.md` | `commands/*.md` |
| `skills` | `.cursor/skills/*/SKILL.md` | `skills/*/SKILL.md` |
| `agents` | `.cursor/agents/*.md` | `agents/*.md` |
| `hooks` | `.cursor/hooks.json` | `hooks/hooks.json` |
| `mcp.servers` | `.cursor/mcp.json` | `mcp.json` |
| target-specific settings | `tools.cursor` | 不映射 |
| `variables` | — | `plugin.json#variables`（透传） |
| `tools.cursor.marketplace` | `.cursor-plugin/marketplace.json` | `.cursor-plugin/marketplace.json` |
| Confirm | `unconfirmed` | `unconfirmed`（结构证据） |

`scope: "user"` 的 `skills` 映射为 `~/.cursor/skills/`，`mcp.servers` 映射为
`~/.cursor/mcp.json` 并保留已有 `mcpServers` 与其他顶层字段。用户级 MCP 的远程
`url`、`headers` 和环境引用沿用同一 Canonical 结构。

## 3. 转换边界

- Skills / Agents / Commands 保留 YAML frontmatter（`name`、`description`）。
- Project hooks 写 `{ version: 1, hooks }`；Plugin hooks 写 `{ hooks }`（无 version）。
- Hooks 事件名：Canonical PascalCase → Cursor camelCase。
- MCP command 型 server 自动补 `type: "stdio"`。
- `tools.cursor.marketplace` 按 Cursor 官方多插件仓库格式写入
  `.cursor-plugin/marketplace.json`，支持字符串或带 `path` 的对象形式，插件名必须唯一，
  `source` 必须是仓库内相对路径，清单大小不超过 10 MB。
- 空 hooks / 空 mcp 不写文件。

## 4. 当前差距

| 层级 | 状态 | 缺口 |
| --- | --- | --- |
| Read | Implemented | project 与 plugin 自动检测 |
| Write | Implemented | `--artifact plugin` 可用 |
| Artifact | Implemented | project 与 Plugin 均已实现 |
| Confirm | Implemented | 无原生 CLI；返回 `unconfirmed` |

`fixtures/failures/` 提供脱敏安全合同：字面量 MCP env 拒绝、hook 路径穿越拒绝、未知 hook 事件透传。
OpenClaw `compatible-bundle` 可通过显式 `tools.openclaw.bundleAdapter: "ai-jue-adapter-cursor"`
复用本 Adapter 的 plugin 布局。旧 `bundleFormat` 值由通用规范化阶段迁移。

## 5. Marketplace 依据

在 `ai.config.js` 中将索引放入 `tools.cursor.marketplace`：

```js
export default {
  tools: {
    cursor: {
      marketplace: {
        name: "jue-marketplace",
        owner: { name: "Example Org" },
        plugins: [{ name: "review-tools", source: "review-tools" }],
      },
    },
  },
};
```

Marketplace 结构依据 [Cursor Plugins reference](https://prod.cursor.com/docs/reference/plugins#cursor-multi-plugin-repositories)，MCP 作用域依据 [Cursor MCP](https://cursor.com/docs/mcp)，均核验于 2026-11-29。Adapter 只生成声明文件，Cursor Marketplace 的人工审核与发布仍由用户完成。
