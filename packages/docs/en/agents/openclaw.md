# OpenClaw

> Jue status: Read, Write, and Confirm are Implemented
> (`packages/ai-jue-adapter-openclaw/`). **workspace** and
> **`compatible-bundle`**
> ([RFC-0002](../developer/rfcs/0002-plugin-artifact-apply.md)) both ship.
> The latter loads the compatible Extension selected by the target-private
> `tools.openclaw.bundleAdapter` value and follows OpenClaw's official Bundle
> discovery path. Legacy `bundleFormat` configuration is migrated to an
> explicit `bundleAdapter` provider before the Adapter runs.
> The OpenClaw native runtime surface remains an Agent-specific Artifact surface
> in the official capability table; Jue's Canonical mapping focuses on workspace
> and compatible-bundle.
> Workspace `capabilities` honestly declare
> `rules`/`commands`/`agents`/`mcp: "degraded"`.
>
> Official sources: [Plugin bundles](https://docs.openclaw.ai/plugins/bundles),
> [Plugins](https://docs.openclaw.ai/tools/plugin),
> [Building plugins](https://docs.openclaw.ai/plugins/building-plugins),
> [Plugin Manifest](https://docs.openclaw.ai/plugins/manifest)

## 1. Official surfaces (two layers)

### 1.1 Workspace (project tree)

`AGENTS.md`, `skills/<name>/SKILL.md`, `hooks/<name>/HOOK.md`+`handler.js`.
OpenClaw's global Agent surface manages `commands`/`agents` runtime entry points;
the project tree contains `AGENTS.md`, skills, and hooks, while MCP lives in the
global `openclaw.json`.

### 1.2 Installable plugins (current docs)

| Format | Marker | Role |
| --- | --- | --- |
| Compatible bundle | `.claude-plugin/` / `.codex-plugin/` (or default Claude layout) | Content packs; mapped skills/hooks/MCP; **narrow trust boundary** |
| Native plugin | `openclaw.plugin.json` + `package.json#openclaw.extensions` | In-process tools/channels/providers |

```bash
openclaw plugins install ./my-bundle
openclaw plugins list    # bundles show Format: bundle + Bundle format
openclaw plugins inspect <id>
```

Jue's compatible-bundle detection reads the Bundle markers above; the native
runtime surface is handled independently by OpenClaw's official loader.

Bundle mapping highlights:

- skills: all formats
- Claude `commands/` → skill roots
- hooks: only OpenClaw-style `HOOK.md`+handler execute (mainly Codex-compatible packs); Claude `hooks/hooks.json` is detect-only
- agents: often detect-only for Claude
- MCP: merged into embedded settings

## 2. Intended Jue mapping

| Canonical / Adapter duty | OpenClaw |
| --- | --- |
| `context.global` | Workspace: `AGENTS.md` (managed block) |
| `skills` | Workspace: `skills/<name>/`; Bundle: Claude/Codex plugin layout; both preserve `references/`, `scripts/`, and `assets/` support files |
| `hooks` | Workspace: `HOOK.md`+`handler.js`; Bundle: prefer Codex base to execute |
| `commands` / `agents` / `mcp.servers` | Workspace: honest `degraded`; Bundle: per official mapping / detect-only |
| Artifact | `workspace` \| `compatible-bundle` (RFC-0002) |
| Confirm | Workspace: `openclaw --profile … config validate`; Bundle: install in a temporary profile and compare `plugins list --json` with `plugins inspect <id> --json` |

## 3. Conversion boundary

For a `compatible-bundle`, choose an installed writer with `tools.openclaw.bundleAdapter`. Jue looks for an explicit Claude manifest, then Codex, then `tools.openclaw.pluginManifest`, before deriving a name from the preset. Check the generated manifest and the OpenClaw plugin inventory.

During confirmation, Jue checks the local `openclaw plugins install --help` in a temporary profile and passes `--accept-capabilities` only if listed. After installation, Jue locates the manifest entry in `plugins list --json` and uses its ID for `plugins inspect <id> --json`.

If confirmation fails, start with the generated `.claude-plugin/plugin.json` or `.codex-plugin/plugin.json`. In a test profile where the plugin is installed, compare the inventory and details for the same ID. Check the manifest name and any declared version. Look for `enabled: true`, `status: loaded`, `format: bundle` and a `bundleFormat` matching the directory (`claude` or `codex`). Finally, start a fresh session in your working profile and check the skill and its attachments.

- Workspace MCP stays outside the project-level Artifact, protecting the
  user's global `openclaw.json`.
- `compatible-bundle` selects an Extension through
  `tools.openclaw.bundleAdapter`. Existing `bundleFormat: "claude" | "codex" |
  "auto"` is migrated during merged-config normalization. `auto`
  selects a provider according to whether hooks are present.
- Canonical packs keep the Bundle's narrow trust boundary; the OpenClaw native
  runtime surface stays described by the Agent's official capability table.
- When hooks run under OpenClaw, choose the Codex bundle base; without runnable
  hooks, the Claude base is the default.
- The Host loads the provider through the guarded Extension loader and injects
  its writer into the OpenClaw Adapter. The OpenClaw Adapter does not import a
  concrete Agent package.

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read / Write / Confirm (workspace) | Implemented | `packages/ai-jue-adapter-openclaw/` |
| Artifact `compatible-bundle` | Implemented | Uses explicit `tools.openclaw.bundleAdapter`; legacy `bundleFormat` is migrated during normalization; install confirm needs the local `openclaw` CLI (skipped when it is not installed) |
| Native plugin Artifact | Unsupported | Explicitly out of scope (OpenClaw's official loader handles it); official runtime surface documented separately from Canonical bundles (not a gap) |
