# Codex

> Jue status: Read, Write, Artifact (both project and Plugin), and Confirm are
> all Implemented (`packages/ai-jue-adapter-codex/`). `capabilities` honestly
> declares two degraded boundaries: `commands: "degraded"` (the
> custom-commands mechanism is deprecated) and `rules: "degraded"` (no
> separate rules directory; folded into AGENTS.md). MCP supports project and
> user `.codex/config.toml` roots and preserves unmanaged TOML tables.
>
> Official sources: [Codex Customization](https://developers.openai.com/codex/concepts/customization),
> [Codex Plugins](https://developers.openai.com/codex/plugins/build), and
> [Docs MCP](https://developers.openai.com/learn/docs-mcp). MCP project/user
> paths and HTTP configuration were verified on 2026-11-29.

## 1. Official surface

Codex uses `AGENTS.md`, skills, custom agents, MCP, hooks, and project
`.codex/config.toml`. A Codex Plugin is an installable bundle that can combine
skills, commands, tools, MCP config, hooks, assets, apps, and marketplace metadata.

## 2. Intended Jue mapping

| Canonical / Facet | Codex |
| --- | --- |
| `context.global` / `rules` | `AGENTS.md` |
| `skills` / `commands` | `.agents/skills/*/SKILL.md` |
| `agents` | `.codex/agents/*.toml` |
| `hooks` | `.codex/hooks.json` or one canonical config form |
| `mcp.servers` | project/user `.codex/config.toml`; Plugin `.mcp.json` |
| target-specific settings | `tools.codex` |
| Artifact | project-native config or Codex Plugin (`.codex-plugin/plugin.json`) |
| Confirm | Plugin: real `codex plugin marketplace add`+`plugin add`+`plugin list --json` (isolated `CODEX_HOME`); project/user: no equivalent native validator, honestly reports `unconfirmed` |

With `scope: "user"`, the Adapter currently writes only MCP to the user-root
configuration. Other Canonical capabilities fail before writing instead of
being projected into a user root with project semantics.

## 3. Conversion boundary

`AGENTS.md` scope must survive conversion. App/runtime tools, marketplace
metadata and authorization are preserved by the Adapter or handled as Artifact install
facets. Jue manages one hook representation per layer.

Hooks may provide both `script` and `commandWindows` for platform-specific commands.
Codex's native `command` and `commandWindows` fields round-trip without loss.

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read | Implemented | `packages/ai-jue-adapter-codex/src/read.ts` |
| Write | Implemented | `packages/ai-jue-adapter-codex/src/write.ts`, driven by the Core executor; `jue apply --adapter codex --dry-run/--check` verified working |
| Artifact | Implemented | Both project and Plugin (`.codex-plugin/plugin.json`) are implemented |
| Confirm | Implemented | Plugin goes through real `codex plugin marketplace add`/`plugin add`/`plugin list --json` (replayable via `scripts/verify-codex-native.js`); project/user scopes honestly report `unconfirmed` |
