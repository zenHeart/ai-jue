# Antigravity / Agy

When a project and a personal skill share a name, check `locations` with `jue inspect --assets --adapter agy`, then check which copy the client uses. After migration, follow the relative paths in `SKILL.md` to verify `references/`, `assets/` and `scripts/`. Jue compares attachment contents. The destination environment controls execute permissions. Review scripts first, then use the appropriate interpreter from the skill directory, for example `node scripts/check.js`.

Project files in `.agents/rules/*.md` and `.agents/agents/*.md` can also be originals. Jue records a local baseline for newly generated files and checks it when refreshing the preset. Compare local edits first. Keep older files without a baseline and preview in an empty project or with a separate [configuration source](../guide/configuration-guide.md).

Jue can convert handwritten project files and files captured with `jue init --from claude` in place. Preview the added Agy metadata such as a rule's `trigger`. You can still edit the original afterwards. Separate the sources first if an inline definition or a file in a different output directory has the same name.

**Capture succeeded, but preview reports a conflict on `review`.** Agy maps commands and skills to `.agents/skills/<name>/SKILL.md`. The `base` preset supplies a `review` command. If the [team preset](../guide/creating-a-preset.md) or a captured skill supplies `review` too, Jue stops before writing. Keep both originals.

- To try captured assets alone in a fresh project, omit the `presets: ["base"],` line in the generated `jue.config.js`. Keep the Adapter settings. This leaves out **all** assets from `base`.
- To keep both entries, choose distinct names when authoring the team skill and command. Match the skill directory, its `name` and any references. Check the two paths with `npx jue apply --adapter antigravity --dry-run` before writing.

Jue maps Google Antigravity project, user, and plugin surfaces through the
`antigravity` Adapter. Project files use `.agents/`, personal files use
`~/.gemini/config/`, and plugin metadata uses `plugin.json`.

## Native mapping

| Canonical capability | Native path | Status |
| --- | --- | --- |
| context | `AGENTS.md` | Implemented |
| rules | `rules/*.md` with `trigger` frontmatter | Implemented |
| commands | `skills/<name>/SKILL.md` projection | Degraded |
| skills | `skills/<name>/SKILL.md` | Implemented |
| agents | `agents/<name>.md` | Implemented |
| hooks | `hooks.json` named event groups | Implemented |
| mcp | `mcp_config.json` and `mcpServers` | Implemented |

When packaging the [team preset](../guide/creating-a-preset.md) as a plugin, keep `AGENTS.md` in the project. Agy 1.6.2 infers HTTP from `url` and stdio from `command` (strict validation on 2026-12-22). The Adapter omits the matching `type` when writing. Existing directories can retain older fields. Generate upgrades in a fresh directory, compare server names, addresses and local options, then run strict validation below.

When changing an MCP server from a local command to HTTP or back, preview first. The Adapter stops before writing if a selected server would combine `url` with `command`, `args` or `env`, even with an empty list or map. Check the source and the existing entry in `mcp_config.json`. Use a different server name to keep both, or back up the file and reconcile the fields before retrying.

Project and user component paths follow Antigravity's customization discovery.
Plugin directories use the same component names at the plugin root and include
`plugin.json`.

## Commands

```bash
npm install -D ai-jue ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
npx jue apply --adapter antigravity
npx jue apply --adapter antigravity --scope user --dry-run
```

## Build and install a plugin

Start in an empty folder named `asset-repo`. Run `npm init -y` and `npm install -D ai-jue ai-jue-adapter-antigravity`. Save this example as `jue.config.js`.

```js
module.exports = {
  extensions: ["ai-jue-adapter-antigravity"],
  skills: {
    review: { name: "review", description: "Identify the installed Jue plugin skill.", prompt: "Return jue-plugin-marker." }
  },
  tools: {
    antigravity: { pluginManifest: { name: "my-jue-plugin", version: "0.1.0" } }
  }
}
```

Create a new sibling directory for the output. Jue writes to the nearest Git root. `--config` selects the source. Check that the preview targets `jue-plugin` and creates only `plugin.json` and `skills/review/SKILL.md`.

```bash
mkdir ../jue-plugin
cd ../jue-plugin
git init
../asset-repo/node_modules/.bin/jue apply --adapter antigravity --config ../asset-repo --artifact plugin --dry-run
```

Apply after review. The Adapter runs strict plugin validation in a temporary home. A missing `agy` returns `unconfirmed`. If validation returns `failed`, the generated files remain in the output directory. Run the validation command below locally for details and fix the errors before installing. Installation updates your personal Agy configuration.

```bash
../asset-repo/node_modules/.bin/jue apply --adapter antigravity --config ../asset-repo --artifact plugin
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

Look for `my-jue-plugin`, version `0.1.0`, `enabled: true` and the `review` skill. To verify invocation, start a fresh session, select the plugin’s `review` skill and check for `jue-plugin-marker` in the response. For plugins with MCP servers, keep both names short to leave room for tool names. If strict validation flags the prefix length, shorten the plugin or server name and validate again. Use runtime references such as `${AGY_TOKEN}` for credentials.

Project and user customizations return `unconfirmed`. Reload the workspace in the Antigravity desktop app, check the skill name and description in the skill menu, then invoke the skill and verify the example in its attachment. Check user skills from a second empty project too.

## After renaming or removing a skill

`jue apply --check` checks the selected outputs. Review [retained copies](../guide/local-preset-development.md#retained-skills) even when the check passes.

1. Back up the source and target, including attachments. Check both names in `.agents/skills/` and `~/.gemini/config/skills/`. Check which other tools read the project directory before changing a copy.
2. If the attachment list conflicts, restore the missing source attachments and preview again. To test a smaller set, generate it in a separate empty Git repository.
3. Build plugins in a fresh empty output directory. Check the exact names under `skills/` before installing, then compare the entire `skills` list from `agy plugin list --json`. Strict validation can pass with both names present.
4. Reload the desktop workspace, check the menu and invoke the new skill. If the old name remains, locate its source before sharing the result.

## Official sources

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
