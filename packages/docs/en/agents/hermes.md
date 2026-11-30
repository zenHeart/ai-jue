# Hermes

> Jue status: Read, Write, and Confirm are Implemented
> (`packages/ai-jue-adapter-hermes/`). **workspace** ships as the default for
> Canonical packs; the optional thin `skill-plugin`
> ([RFC-0002](../developer/rfcs/0002-plugin-artifact-apply.md) Phase B) also
> ships. Official Hermes “plugins” use `plugin.yaml` + Python `register(ctx)`
> runtime extensions that can bundle skills via `ctx.register_skill`; the thin
> Artifact follows that official plugin.yaml surface.
> `capabilities` honestly declare `rules/hooks: "unsupported"`,
<<<<<<< HEAD
> `commands/agents: "degraded"`, `skills/mcp: "supported"`. Hermes-specific
> `cron/jobs.json` passes through via the target-private `tools.hermes.cron`
> escape hatch, keeping the Canonical top level closed to `context` and the
> six atomic Capabilities (see
=======
> `commands/agents: "degraded"`, `skills/mcp: "supported"`. The target-private
> `tools.hermes.cron` configuration writes workspace `cron/jobs.json` and stays
> outside the Canonical DSL (see
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
> [implementation-status](../developer/implementation-status.md)).
>
> Official sources: [Plugins](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins),
> [Build a Hermes Plugin](https://hermes-agent.nousresearch.com/docs/guides/build-a-hermes-plugin),
> [Hermes Agent](https://github.com/NousResearch/hermes-agent)

## 1. Official surface

A real Hermes install (`~/.hermes/`) exposes the project-level surface
`MEMORY.md` (shared context, semantically similar to Claude's `CLAUDE.md`),
`skills/<category>/<name>/SKILL.md` (three levels deep, deeper than the one
level used by Claude/Codex/OpenClaw), `config.yaml`'s `mcp.servers`, and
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
| `mcp.servers` | `config.yaml`'s `mcp.servers` |
<<<<<<< HEAD
=======
| `tools.hermes.cron` | Full-file pass-through of `cron/jobs.json`, workspace Artifact only |
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
| `rules` / `hooks` | Honestly `unsupported`: no per-workspace surface |
| `commands` / `agents` | Honestly `degraded`: the like-named block in `config.yaml` is global runtime policy; read/write are no-ops |
| target-specific settings | `tools.hermes` (`tools.hermes.cron` is a full-file pass-through of `cron/jobs.json`) |
| Artifact | `workspace` (skills+mcp); `skill-plugin` (`plugin.yaml` + register_skill-only `__init__.py` + flat `skills/`; mcp stays on workspace) |
| Confirm | Workspace: run `tirith config validate` when `tirith` is available, otherwise return `unconfirmed`; skill-plugin: structural evidence from `plugin.yaml`, the `register_skill` initializer, and skill roots |

Put scheduled jobs under `tools.hermes.cron` in `ai.config.js`:

```js
export default {
  tools: {
    hermes: {
      cron: {
        "daily-review": {
          name: "daily-review",
          prompt: "echo review",
          schedule: "0 9 * * *",
          enabled: true,
        },
      },
    },
  },
};
```

The private job configuration participates only in workspace Artifact writes.
Reading a Hermes workspace does not add it to the Canonical result.

## 3. Conversion boundary

- Hermes general plugins may register Python tools/hooks/commands/platforms;
  `skill-plugin` selects the `register_skill` capability as a lightweight
  distribution surface for Canonical skills, keeping the distributed text
  capabilities aligned with that boundary.
- To distribute skills: `skill-plugin` generates `register_skill` boilerplate
  plus flat `skills/`; mcp/context stay on workspace apply.
- ACP, Gateway, and HTTP are Transport/Runtime facets alongside the Capability set.
- Self-learning, memory, profile, and session state remain Agent runtime state;
  reusable Presets focus on portable Capability data.
<<<<<<< HEAD
- `cron/jobs.json` is a Hermes-specific surface passed through via the target-private
  `tools.hermes.cron` escape hatch. Projects migrating from a top-level `cron`
  key should move it under `tools.hermes.cron`; the emitted `cron/jobs.json`
  remains identical.
=======
- `tools.hermes.cron` is the Adapter's target-private pass-through configuration.
  It is absent from the Canonical read result, and the implementation-status page
  records its mapping boundary.
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

## 4. Current gaps

| Level | Status | Gap |
| --- | --- | --- |
| Read | Implemented | `packages/ai-jue-adapter-hermes/src/read.ts` |
| Write | Implemented | `packages/ai-jue-adapter-hermes/src/write.ts`, driven by the Core executor |
| Artifact | Implemented | `workspace` + thin `skill-plugin` (skills / `plugin.yaml` / `register_skill`; MCP stays on workspace); runtime extensions follow the official Hermes surface |
| Confirm | Implemented | Workspace: real `tirith config validate` when available and explicit `unconfirmed` when the command is absent; skill-plugin: structural evidence from the generated plugin surface |
