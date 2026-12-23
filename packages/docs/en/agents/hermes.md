# Hermes

> Jue status: Read, Write, Artifact, and Confirm are Implemented
> (`packages/ai-jue-adapter-hermes/`). **workspace** ships as the default for
> Canonical packs; the optional thin `skill-plugin`
> ([RFC-0002](../developer/rfcs/0002-plugin-artifact-apply.md) Phase B) also
> ships. Official Hermes “plugins” use `plugin.yaml` + Python `register(ctx)`
> runtime extensions that can bundle skills via `ctx.register_skill`; the thin
> Artifact follows that official plugin.yaml surface.
> `capabilities` honestly declare `rules/hooks: "unsupported"`,
> `commands/agents: "degraded"`, `skills/mcp: "supported"`. Hermes-specific
> `cron/jobs.json` passes through via the target-private `tools.hermes.cron`
> escape hatch, keeping the Canonical top level closed to `context` and the
> six atomic Capabilities (see
> [implementation-status](../developer/implementation-status.md)).
>
> Official sources: [Plugins](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins),
> [Build a Hermes Plugin](https://hermes-agent.nousresearch.com/docs/guides/build-a-hermes-plugin),
> [Hermes Agent](https://github.com/NousResearch/hermes-agent)

## Check the server Hermes will actually use {#mcp}

**Keep MCP setup separate when delivering a preset to Hermes 1.0.8.** Adapter 3.1.1 reads and writes the nested `mcp.servers` field in `config.yaml`. [Hermes MCP](https://hermesagent.com/docs/user-guide/features/mcp) reads the top-level `mcp_servers` field. With the same name in both places, Hermes can keep using the old command even when `jue apply --check` passes.

Preview the preset with `jue apply --adapter hermes --dry-run`. Check the selected profile’s `config.yaml` locally, including the server name, command or URL and environment variable references. Keep paused entries out of the delivery. Review each service before allowing a connection. Treat discovery and a successful tool call as separate checks.

Checked on 2026-12-23 against the [Hermes 1.0.8 loader](https://github.com/NousResearch/hermes-agent/blob/a6a705983d77be85fa50121eb5f7768f4f6c321d/tools/mcp/transport.py#L1503-L1526) and isolated Jue output for both scopes. Native connections remain unverified.

## 1. Official surface

A real Hermes install (`~/.hermes/`) exposes the project-level surface
`MEMORY.md` (shared context, semantically similar to Claude's `CLAUDE.md`),
`skills/<category>/<name>/SKILL.md` (three levels deep, deeper than the one
level used by Claude/Codex/OpenClaw), `config.yaml`'s `mcp_servers`, and
`cron/jobs.json`. The `~/.hermes/hooks/` directory is part of the runtime
surface; `hooks_auto_accept` is a session-level policy. `agent:`/`commands:` are
global `config.yaml` runtime blocks. Hermes also offers plugins, ACP, TUI
Gateway JSON-RPC, and an OpenAI-compatible HTTP API; these runtime integration
surfaces are tracked as Agent-specific surfaces, with implementation status
recorded by the Adapter documentation.

## 2. Intended Jue mapping

| Canonical / Facet | Hermes |
| --- | --- |
| `context.global` | `MEMORY.md` (managed block) |
| `skills` | `skills/<category>/<name>/SKILL.md` (three levels), preserving `references/`, `scripts/`, and `assets/` support files |
| `mcp.servers` | [Adapter output and the Hermes 1.0.8 key](#mcp) in `config.yaml` |
| `rules` / `hooks` | Honestly `unsupported`: no per-workspace surface |
| `commands` / `agents` | Honestly `degraded`: the like-named block in `config.yaml` is global runtime policy; read/write are no-ops |
| target-specific settings | `tools.hermes` (`tools.hermes.cron` is a full-file pass-through of `cron/jobs.json`) |
| Artifact | `workspace` (skills+mcp); `skill-plugin` (`plugin.yaml` + register_skill-only `__init__.py` + flat `skills/`; mcp stays on workspace) |
| Confirm | Workspace: run `tirith config validate` when `tirith` is available, otherwise return `unconfirmed`; skill-plugin: structural evidence from `plugin.yaml`, the `register_skill` initializer, and skill roots |

## 3. Conversion boundary

To distribute Hermes skills, set `name`, `version` and `description` in `tools.hermes.pluginManifest`. Preview with `jue apply --adapter hermes --artifact skill-plugin --dry-run`. After applying, check the name and version in `plugin.yaml`. Hermes keeps its own plugin identity even when other Agents have manifests.

- Hermes general plugins may register Python tools/hooks/commands/platforms;
  `skill-plugin` selects the `register_skill` capability as a lightweight
  distribution surface for Canonical skills, keeping the distributed text
  capabilities aligned with that boundary.
- To distribute skills: `skill-plugin` generates `register_skill` boilerplate
  plus flat `skills/`; mcp/context stay on workspace apply.
- ACP, Gateway, and HTTP are Transport/Runtime facets alongside the Capability set.
- Self-learning, memory, profile, and session state remain Agent runtime state;
  reusable Presets focus on portable Capability data.
- `cron/jobs.json` is a Hermes-specific surface passed through via the target-private
  `tools.hermes.cron` escape hatch. Projects migrating from a top-level `cron`
  key should move it under `tools.hermes.cron`; the emitted `cron/jobs.json`
  remains identical.

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read | Implemented | `packages/ai-jue-adapter-hermes/src/read.ts` |
| Write | Implemented | `packages/ai-jue-adapter-hermes/src/write.ts`, driven by the Core executor |
| Artifact | Implemented | `workspace` + thin `skill-plugin` (skills / `plugin.yaml` / `register_skill`; MCP stays on workspace); runtime extensions follow the official Hermes surface |
| Confirm | Implemented | Workspace: real `tirith config validate` when available and explicit `unconfirmed` when the command is absent; skill-plugin: structural evidence from the generated plugin surface |
