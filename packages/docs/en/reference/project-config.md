# Project Configuration Reference

> [!NOTE]
> `targets.<adapter>` `artifact`, `enabled`, and `scope` values participate in
> apply selection. `scope` is exactly `project | user`; CLI `--scope` wins over
> target configuration, and the default is `project`. An Adapter must
> explicitly declare `user` support before it can write under the user home.

The recommended project configuration file is root `ai.config.js` (several
additional config filenames are also discovered via `cosmiconfig`; see
"Discovery and errors" below). It selects Presets, Extensions, and Targets and
supplies highest-priority project overrides. Preset `package.json#ai` is a
different container; see [Preset Manifest](preset-manifest.md).

```js
export default {
  presets: ["base", "team"],
  capabilities: {},
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
    "ai-jue-adapter-openclaw"
  ],
  targets: {
    claude: { artifact: "project", scope: "user" },
    codex: { artifact: "auto", scope: "project" }
  },
  context: { global: "Project-specific constraints." },
  skills: {},
  agents: {},
  commands: {},
  rules: {},
  hooks: {},
  mcp: { servers: {} },
  tools: { codex: {}, openclaw: {} },
  language: "en"
};
```

## Top-level fields

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `presets` | `string[]` | `[]` | Ordered Preset references |
| `capabilities` | `Record<string, CapabilityRef>` | `{}` | External leaf Capabilities |
| `extensions` | `string[]` | unset (auto-discovery) | Explicit Extension trust allowlist; when declared, only listed packages load |
| `targets` | `Record<string, TargetSelection>` | `{}` | Targets and Artifact choices |
| `context.global` | `string` | `""` | Highest-priority project context |
| `skills` | `Record<string, Skill>` | `{}` | Inline skill overrides |
| `agents` | `Record<string, Agent>` | `{}` | Inline agent overrides |
| `commands` | `Record<string, Command>` | `{}` | Inline command overrides |
| `rules` | `Record<string, Rule>` | `{}` | Inline rule overrides |
| `hooks` | `Record<string, Hook>` | `{}` | Inline hook overrides |
| `mcp.servers` | `Record<string, McpServer>` | `{}` | MCP servers |
| `tools` | `Record<string, unknown>` | `{}` | target-specific settings |
| `language` | `"zh" \| "en"` | `"en"` | Generated-content language |

Unknown fields fail.

`McpServer` uses `command` for a local server or `url` for a remote server.
`args`, `env`, `headers`, `type`, `disabled`, `autoApprove`, and `scope` remain
in the Canonical DSL. Credentials must use runtime environment references
instead of literal values.

Hermes scheduled jobs use `tools.hermes.cron`. The Hermes workspace Adapter
writes the complete value to `cron/jobs.json` as target-private configuration.

## `TargetSelection`

| Field | Type | Default | Rule |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | `false` skips auto-discovery and `--all`; an explicit `--adapter` remains an explicit user selection |
| `artifact` | `string \| "auto"` | `"auto"` | Declared by the Adapter |
| `scope` | `"project" \| "user"` | `"project"` | Select the project or user Artifact root; fail before writing when unsupported by the Adapter |

`auto` selects the Adapter's stable default Artifact. Select a non-default
Artifact explicitly through `artifact` or `--artifact`; the selection stays in
the Artifact conversion environment and never enters Canonical DSL.

Config discovery and Artifact roots are independent. `scope: "user"` still
loads Presets, Capabilities, and the lock from the current project, while Core
authorizes the user home as the Artifact root. Plugin, compatible-bundle, and
skill-plugin kinds cannot be combined with user scope.

## Extension loading

<<<<<<< HEAD
Installing a dependency is not trust. Declaring `extensions` enables the trust
allowlist (accepting package names or built-in short aliases): only Extension
and Adapter packages explicitly listed in `extensions` can load executable
entrypoints; unlisted installed packages are skipped with a visible warning
during discovery, and explicitly requesting an unlisted package via `--adapter`
exits `1`. When `extensions` is omitted, Jue discovers installed Adapters
automatically. `apply` shows and authorizes every actual side effect before
execution.
=======
Installing a dependency is not trust. Automatic discovery loads only packages
listed in `extensions`, or packages named by enabled `targets` when no Extension
list is present. An explicit `--adapter` is a deliberate user selection. `apply`
shows and authorizes every actual side effect before execution.
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

## Merge order

Lowest to highest priority (matching `packages/ai-jue/src/resolver.ts`):

1. `presets` expanded recursively in array order;
2. Project local asset directory `.ai/` (falling back to `.jue/` when `.ai/` does not exist);
3. Root `AGENTS.md` (user content outside managed blocks, merged into `context.global`);
4. Local files declared in `extends`;
5. Project external `capabilities` references;
6. Inline Canonical fields in the project config file;
7. `tools.<target>` passed separately as current-target Adapter configuration.

Context appends; structured capabilities deep-merge by ID; type conflicts fail;
overrides record provenance. Target, Extension, Artifact selection, and
`tools.<target>` never enter the Canonical DSL.

## Discovery and errors

Core discovers project configuration from `<cwd>` via `cosmiconfig("ai")` in
this search order:

`ai.config.{js,cjs,json}` -> `.airc.{js,cjs,json}` ->
`jue.config.{js,cjs,json}` -> `.juerc.{js,cjs,json}` -> `package.json#ai`.

Schema validation failure, unknown fields, duplicate IDs, invalid Targets, or
incompatible Extension APIs exit `1` and prevent partial apply.
