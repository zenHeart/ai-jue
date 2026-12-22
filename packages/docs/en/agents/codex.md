# Codex

Project rules appear in the managed block of `AGENTS.md`. Path patterns and `alwaysApply` travel as guidance. Codex interprets the scope when reading the instructions. Project commands become explicitly invoked skills named `$jue-command-<id>`. For example, use `$jue-command-repo-governance` after repository bootstrap. An existing skill with the generated command name blocks that conversion. For matching project and user skills, [check both locations](../guide/agent-quickstarts.md#which-copy). Native reads expose the resulting instructions and skills. Both mappings are graded `degraded` because the native shapes differ from the source.

See [project instructions](https://developers.openai.com/codex/guides/agents-md/) and [skill invocation policy](https://developers.openai.com/codex/skills/) (checked 2026-12-21).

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
| `mcp.servers` | Read project `.codex/config.toml` (writes report `degraded`), read and write user `~/.codex/config.toml` and Plugin `.mcp.json` |
| target-specific settings | `tools.codex` |
| Artifact | project-native config or Codex Plugin (`.codex-plugin/plugin.json`) |
| Confirm | Plugin: real `codex plugin marketplace add`+`plugin add`+`plugin list --json` (isolated `CODEX_HOME`); project/user: no equivalent native validator, honestly reports `unconfirmed` |

User scope supports instructions in `~/.codex/AGENTS.md`, skills in `~/.agents/skills/` and MCP. Commands, agents and hooks fail before writing in user scope.

With `--scope user`, Jue updates the named [MCP servers](https://developers.openai.com/codex/mcp/) in `~/.codex/config.toml`. Each supplied definition replaces the entry with that name. Other servers stay in place. Preview with `--dry-run` and verify the names before applying. (Checked 2026-12-22.)

To pause a server while keeping its configuration, set `disabled: true` on its entry in Jue’s `mcp.servers`. Reapply with `ai-jue-adapter-codex` 3.1.5 or later and look for `enabled = false` in TOML. To resume, set `disabled: false` and reapply. Check the server’s `enabled` value locally with `codex mcp list --json`. Keep the full output private. This verifies the state Codex sees. Test tool invocation separately.

## 3. Conversion boundary

To package a team preset, set `name` and `version` in `tools.codex.pluginManifest`. Check the output directory and verify `.codex-plugin/plugin.json`. Shared plugin manifests use an explicit Claude name first, then an explicit Codex name, before deriving one from the first preset.

`AGENTS.md` scope must survive conversion. App/runtime tools, marketplace
metadata and authorization are preserved by the Adapter or handled as Artifact install
facets. Jue manages one hook representation per layer.

Hooks may provide both `script` and `commandWindows` for platform-specific commands.
Codex's native `command` and `commandWindows` fields round-trip without loss. On Windows, the preview checks the selected command for POSIX environment assignments and reports the event without printing the command.

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read | Implemented | `packages/ai-jue-adapter-codex/src/read.ts` |
| Write | Implemented | `packages/ai-jue-adapter-codex/src/write.ts`, driven by the Core executor; `jue apply --adapter codex --dry-run/--check` verified working |
| Artifact | Implemented | Both project and Plugin (`.codex-plugin/plugin.json`) are implemented |
| Confirm | Implemented | The Codex CLI checks plugin installation and enablement in a temporary `CODEX_HOME`. Project and user configurations return `unconfirmed`. |

After `npm run build`, run `node scripts/verify-codex-native.js` from the repository root. It reads back the project's `AGENTS.md`, then generates a separate test plugin and installs it in isolation with `codex plugin marketplace add` and `codex plugin add`. The check passes only when `codex plugin list --json` reports that plugin with both `installed` and `enabled` set to `true`. A missing Codex CLI causes a nonzero exit. To verify discovery of a specific skill, check the skill list in a fresh session in the target project.
