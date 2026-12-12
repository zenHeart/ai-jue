# Grok Build and the Cursor layout

For terminal use, Jue targets Grok Build 2.x through the published `ai-jue-adapter-cursor`. See [how to verify project skills](../guide/agent-quickstarts.md#four-skills). The tables below describe the Adapter’s Cursor-format output.

> Jue status: Read, Write, Artifact (project and Plugin), and Confirm are all
> Implemented (`packages/ai-jue-adapter-cursor/`). Cursor has no headless Plugin
> validator; `confirm()` returns `unconfirmed` for both project and plugin, with
> structural evidence for plugin (honest downgrade, not a gap).
> `adapter-creator` records the project/plugin dual layout against
> `packages/ai-jue-adapter-cursor/src/capabilities/layout.ts`.
>
> Official references: [Cursor Rules](https://docs.cursor.com/context/rules),
> [Agent Skills](https://docs.cursor.com/context/skills),
> [Subagents](https://docs.cursor.com/context/subagents),
> [Hooks](https://docs.cursor.com/context/hooks),
> [MCP](https://docs.cursor.com/context/mcp),
> [Plugins](https://cursor.com/docs/plugins#creating-plugins)

## 1. Official surface

### 1.1 Project (workspace tree)

Root `AGENTS.md`, `.cursor/rules/*.mdc`, `.cursor/commands/*.md`,
`.cursor/skills/<name>/SKILL.md`, `.cursor/agents/<name>.md`,
`.cursor/hooks.json`, `.cursor/mcp.json`, plus `.cursor/settings.json`,
`.cursorignore`, and `.cursorindexingignore`.

User-scoped MCP uses `~/.cursor/mcp.json`. With `scope: "user"`, the Adapter
writes only this MCP surface. Other Capabilities remain project-scoped. The
path and project/user merge precedence follow Cursor's MCP documentation,
verified on 2026-11-29.

### 1.2 Plugin (distributable bundle)

`.cursor-plugin/plugin.json` manifest plus root-level `rules/`, `skills/`,
`agents/`, `commands/`, `hooks/hooks.json`, and `mcp.json`. Multi-plugin
repositories can also declare the owner, metadata, and plugin sources in
`.cursor-plugin/marketplace.json`. Local test path:
`~/.cursor/plugins/local/<name>` then Reload Window.

## 2. Intended Jue mapping

| Canonical / adapter duty | Project | Plugin |
| --- | --- | --- |
| manifest | — | `.cursor-plugin/plugin.json` |
| `context.global` | root `AGENTS.md` (managed block) | not mapped |
| `rules` | `.cursor/rules/*.mdc` | `rules/*.mdc` |
| `commands` | `.cursor/commands/*.md` | `commands/*.md` |
| `skills` | `.cursor/skills/*/SKILL.md` | `skills/*/SKILL.md` |
| `agents` | `.cursor/agents/*.md` | `agents/*.md` |
| `hooks` | `.cursor/hooks.json` | `hooks/hooks.json` |
| `mcp.servers` | `.cursor/mcp.json` | `mcp.json` |
| target-specific settings | `tools.cursor` | not mapped |
| `variables` | — | `plugin.json#variables` (passthrough) |
| `tools.cursor.marketplace` | `.cursor-plugin/marketplace.json` | `.cursor-plugin/marketplace.json` |
| Confirm | `unconfirmed` | `unconfirmed` (structural evidence) |

With `scope: "user"`, `mcp.servers` maps to `~/.cursor/mcp.json`, preserving
existing `mcpServers` and unrelated top-level fields. Remote `url`, `headers`,
and environment references use the same Canonical shape.

## 3. Conversion boundaries

- Skills, agents, and commands keep YAML frontmatter (`name`, `description`).
- Project hooks write `{ version: 1, hooks }`; plugin hooks write `{ hooks }` (no version).
- Hook events: Canonical PascalCase → Cursor camelCase.
- Command-based MCP servers get `type: "stdio"`.
- `tools.cursor.marketplace` writes `.cursor-plugin/marketplace.json` in
  Cursor's multi-plugin repository format. Each `plugins[].source` may be a
  string or an object with a `path`, plugin names must be unique, every source
  path must stay within the repository, and the manifest must be at most 10 MB.
- Empty hooks or MCP sets must not write files.

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read | Implemented | auto-detect project vs plugin |
| Write | Implemented | `--artifact plugin` works |
| Artifact | Implemented | project and Plugin both implemented |
| Confirm | Implemented | no native CLI; returns `unconfirmed` |

`fixtures/failures/` records the redacted security contract: literal MCP env rejection, hook path-escape rejection, and unknown hook-event pass-through.
OpenClaw `compatible-bundle` reuses this Adapter's plugin layout when
`tools.openclaw.bundleAdapter` is explicitly set to `ai-jue-adapter-cursor`.
Legacy `bundleFormat` values are migrated during generic normalization.

## 5. Marketplace contract

Put the index under `tools.cursor.marketplace` in `ai.config.js`:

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

The marketplace shape follows the [Cursor Plugins reference](https://prod.cursor.com/docs/reference/plugins#cursor-multi-plugin-repositories), and MCP scope follows [Cursor MCP](https://cursor.com/docs/mcp), both verified on 2026-11-29. The adapter writes the declaration file. Cursor Marketplace review and publication remain user-controlled steps.
