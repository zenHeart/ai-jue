# Antigravity / Agy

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
    review: { name: "review", description: "Review a change.", prompt: "Review the change." }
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

Apply after review. The Adapter validates the plugin with an isolated home. Installing it updates your personal Agy configuration.

```bash
../asset-repo/node_modules/.bin/jue apply --adapter antigravity --config ../asset-repo --artifact plugin
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

Look for `my-jue-plugin`, version `0.1.0`, `enabled: true` and the `review` skill. For plugins with MCP servers, keep both names short to leave room for tool names. If strict validation flags the prefix length, shorten the plugin or server name and validate again. Use runtime references such as `${AGY_TOKEN}` for credentials.

Project customizations return `unconfirmed`. Open the project in Agy and invoke the generated skill to verify discovery.

## Official sources

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
