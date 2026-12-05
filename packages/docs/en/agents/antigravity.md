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
npm install -D ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
npx jue apply --adapter antigravity
npx jue apply --adapter antigravity --scope user --dry-run
```

Validate a plugin Artifact without using the real Antigravity home:

```bash
agy plugin validate --strict --json <plugin-directory>
```

The Adapter runs this validator for plugin confirmation. Project `.agents/`
customizations have structural round-trip coverage and return `unconfirmed`
until a human opens the target workspace and reads a generated Skill or rule.

## Configuration

Use `tools.antigravity.pluginManifest` when creating a plugin:

```json
{
  "targets": { "antigravity": { "artifact": "plugin" } },
  "tools": {
    "antigravity": {
      "pluginManifest": {
        "name": "my-jue-plugin",
        "version": "0.1.0"
      }
    }
  }
}
```

MCP credentials must remain runtime references such as `${AGY_TOKEN}`. The
Adapter rejects literal credential values.

## Official sources

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
