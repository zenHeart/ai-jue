# ai-jue-adapter-antigravity

Google Antigravity (`agy`) Adapter for the Canonical DSL.

## Install

```bash
npm install -D ai-jue-adapter-antigravity
```

## Native surface

| Artifact | Root | Capabilities |
| --- | --- | --- |
| project | `.agents/` plus `AGENTS.md` | Rules, Skills, Agents, Hooks, MCP, context |
| user | `~/.gemini/config/` plus `AGENTS.md` | Rules, Skills, Agents, Hooks, MCP, context |
| plugin | plugin root plus `plugin.json` | Rules, Skills, Agents, Hooks, MCP |

Canonical commands are emitted as named Skills and are reported as degraded.
Plugin confirmation runs `agy plugin validate --strict --json` in an isolated
home. A missing `agy` returns `unconfirmed`. On `failed`, run the validator locally
for details and resolve any errors before installation. Project and user
configurations return `unconfirmed`. Verify discovery in the desktop app.

## Verify the installed plugin

Use a dedicated Git root for the output. Keep plugin and MCP server names short to leave room for tool names.

Set the generated plugin name and version in
`tools.antigravity.pluginManifest`. From the generated plugin directory, run:

```bash
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

Check the name, version, enabled state and skills in the listing.
[English guide](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/en/agents/antigravity.md)
