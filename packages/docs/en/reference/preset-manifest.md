# Preset npm Package Convention

A Preset is a declarative Capability package, conventionally named
`jue-preset-<id>`, with Jue metadata at `package.json#ai`.

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "files": ["AGENTS.md", "skills", "capabilities"],
  "dependencies": { "jue-preset-base": "^3.2.4" },
  "ai": {
    "presets": ["base"],
    "capabilities": {
      "review": {
        "source": "file:./capabilities/review",
        "type": "skill"
      }
    }
  }
}
```

## `package.json#ai`

| Field | Required | Type | Meaning |
| --- | --- | --- | --- |
| `presets` | No | `string[]` | Recursive dependencies |
| `capabilities` | No | `Record<string, CapabilityRef>` | External leaf references |

At least one local Capability, Preset, or Capability reference is required.

When a team preset builds on another preset, install the npm package through `dependencies` and list the names to compose in `ai.presets`. Use an array even for one name, such as `["base"]`. Each name must contain text after trimming whitespace. A preset with only local assets can omit `ai` or use `"presets": []`.

If the preview reports `jue-preset-team/package.json#ai.presets`, fix the list in the source package and update the project dependency. Run `npx jue apply --adapter codex --dry-run` and check the team instructions and attachments against the originals before applying.

## `CapabilityRef`

| Field | Required | Type |
| --- | --- | --- |
| `source` | Yes | `file:` / `npm:` / `github:` |
| `type` | Yes | `skill` / `agent` / `command` / `rule` / `hook` / `mcp` or a type registered by a trusted Extension, such as `team/badge` |
| `ref` | Conditional | Git ref |
| `path` | No | Relative path inside the source |
| `integrity` | No | Subresource Integrity hash |

Package `capabilities/review/` with the manifest above. The path is relative to the declaring preset. Follow [frozen restore](./cli/capability.md) to verify delivery. For a custom type such as `team/badge`, declare the [Extension that registers it](./extension-api.md) in your project and choose an Adapter that handles the type.

Use an installed npm package name or shorthand in `presets` for a whole preset. A single Capability with `github:` downloads an archive from the referenced repository. When the process provides `githubToken`, `GITHUB_TOKEN`, or `GH_TOKEN`, Jue uses the GitHub API for the same revision and can read private archives. Without a token, it also attempts to reuse the host's `gh auth login` state. The token is used in memory for the request and is never written to the preset, cache, or logs. On a 404, check the repository, revision, and authorization state. Private content can also use an [installed team package](../guide/local-preset-development.md#private-preset) by exact version or an authorized local `file:` directory.

Each reference is one Capability leaf. It neither expands Presets nor returns a
Capability collection.

## Capability inventory

| Path | Canonical |
| --- | --- |
| `AGENTS.md` | `context.global` |
| `skills/<id>/SKILL.md` | `skills.<id>` |
| `commands/<id>.md` or `commands/<id>/prompt.md` | `commands.<id>` |
| `rules/<id>.md` or `rules/<id>/prompt.md` | `rules.<id>` |
| `agents/<id>.md` or `agents/<id>/prompt.md` | `agents.<id>` |
| `hooks/<id>.md`, `hooks/<id>/prompt.md`, or `hooks/<id>/index.json` | `hooks.<id>` |
| `mcp.json` | `mcp` |
| `tools/<target>/config.json` | non-Canonical configuration for that target |

Use one Markdown file for a simple Capability and a same-name directory when
directory structure is needed. One `<id>` within a Capability type uses exactly
one mode. Markdown frontmatter becomes Canonical metadata and the body becomes
Capability content; a hook body becomes `script`. For example, `demo.md` and `demo-compact.md` define independent IDs `demo` and `demo-compact`.

When capturing rules, commands and subagents, Jue keeps `files`, `references`, `scripts` and `assets` from the source Adapter as Markdown metadata. For skills, those keys describe [attachment files](../specs/canonical-model.md). Check how the target Adapter maps each field before relying on it in a client.

Presets contain no Extension entrypoint, install state, credential, user state,
or target Plugin runtime code.

Presets reuse npm packages and add no standalone manifest. Keep declarative
Preset data and executable Extension code in separate npm packages.
