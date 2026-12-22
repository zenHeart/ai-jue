# ai-jue-adapter-openclaw

Use this Adapter to deliver project instructions, skills with attachments
and hooks to an OpenClaw workspace, or distribute a compatible bundle.
See the [OpenClaw guide](https://jue.zenheart.site/en/agents/openclaw.html).

- **Workspace skills** at `<workspace>/skills/<name>/SKILL.md` with
  `name` and `description` in the frontmatter.
- **Workspace hooks** at `<workspace>/hooks/<name>/HOOK.md` +
  `handler.js` (CommonJS `module.exports = async function handler(event)`,
  `metadata.openclaw.events` is an array like `["command:new"]`).
- **Workspace context** at `<workspace>/AGENTS.md`.
- **Global MCP** in `~/.openclaw/openclaw.json` under `mcp.servers`.

Preview the workspace with `jue apply --adapter openclaw --dry-run`.
Review the `degraded` entries for rules, commands, agents and MCP before applying.
Jue validates workspace configuration with `openclaw config validate --json`
in an isolated profile.

## Compatible bundle provider

Compatible bundles load an Extension package selected by the target-private
`tools.openclaw.bundleAdapter` value. The package must expose the standard
`defineExtension()` Adapter contract and produce a compatible bundle Artifact.
This keeps OpenClaw independent from any specific Agent package.
The Host loads the provider through the guarded Extension loader and injects
its writer into the OpenClaw Adapter. `bundleAdapter` must reference a trusted
package. The Adapter does not import a concrete Agent package.

Existing configurations that contain `tools.openclaw.bundleFormat` are
normalized to an explicit `tools.openclaw.bundleAdapter` provider before the
Adapter runs. New configurations should use `bundleAdapter` directly.

For a bundle, Jue installs into a temporary profile and compares
`plugins list --json` with `plugins inspect <id> --json`. Check the plugin name,
declared version, enabled and loaded state, and Claude or Codex bundle format.
Verify the skill separately in your working profile.

## Build / test

```bash
npm run build
npm test
node scripts/verify-openclaw-native.js
```
