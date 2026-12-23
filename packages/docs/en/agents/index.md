# Agent Support Profiles

This section records official target surfaces, intended Jue mappings, and
current implementation. It does not redefine the [Canonical
model](../specs/canonical-model.md) or [Extension](../architecture/index.md)
protocols.

## Where does each part of a preset go? {#outputs}

Use the [team handoff preset](../guide/creating-a-preset.md) to compare project files. OpenClaw and Hermes use workspace output. Paths show what Jue generates. Verify native discovery, event execution and service connections separately.

| Agent | Instructions | Rule | Command | Skill | Subagent | Hook | MCP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Code | `CLAUDE.md` | `.claude/rules` | `.claude/commands` | `.claude/skills` | `.claude/agents` | `.claude/settings.json` | `.mcp.json` |
| Codex | `AGENTS.md` | `AGENTS.md` | `jue-command-handoff` | `.agents/skills` | `.codex/agents/*.toml` | `.codex/hooks.json` | — |
| Antigravity / Agy | `AGENTS.md` | `.agents/rules` | `.agents/skills/handoff` | `.agents/skills` | `.agents/agents` | `.agents/hooks.json` | `.agents/mcp_config.json` |
| WorkBuddy | `.codebuddy/CODEBUDDY.md` | `.codebuddy/rules` | `.workbuddy/commands` | `.workbuddy/skills` | `.workbuddy/agents` | `.workbuddy/settings.json` | `.mcp.json` |
| OpenClaw | `AGENTS.md` | — | — | `skills` | — | `hooks/SessionStart/` | — |
| Hermes | `MEMORY.md` | × | — | `skills/general` | — | × | [`config.yaml` · check server key](./hermes.md#mcp) |

A dash means this example reports a conversion warning and writes no corresponding setting. A cross stops the batch with exit 2. On Hermes, preview with `--skip-unsupported` only after accepting the omissions. [Review Codex rule and command conversion](../guide/local-preset-development.md). [WorkBuddy desktop connectors](../guide/migration.md#workbuddy) require user scope. [Grok Build](./grok.md) shares skill directories with Codex.

### How can I tell whether an Agent found the handoff preset?

Start in an empty project without the sample MCP server or hook. Check the source in a fresh session. These inventory results come from isolated macOS directories on 2026-12-22. To verify invocation separately, check for the checklist's `team marker` after calling the skill.

- **Claude Code 2.1.353** listed the project command `handoff`, skill `review` and subagent `verifier` at initialization.
- **Codex 0.179.0** returned project entries for `review` and `jue-command-handoff` in `skills/list`. Check that both paths point into this project's `.agents/skills/`.
- **Agy 1.6.2** listed `verifier` with `agy --add-dir . agents` at the root of the reviewed project. Plain `agy agents` missed the project entry and could list a user entry of the same name. Use an empty test profile to distinguish the two.
- **OpenClaw 2026.5.5** listed `review` from `openclaw-workspace` in `openclaw skills list --json`. After adding the example hook separately, `openclaw hooks list --json` showed `SessionStart` with `disabled: true`. Verify execution only with separate authorization.

## Shared maturity levels

| Level | Meaning |
| --- | --- |
| Read | Agent-native config → Canonical DSL |
| Write | Canonical DSL → Agent-native representation |
| Artifact | Generate and maintain target Config / Plugin / Bundle |
| Confirm | Validate through an official CLI, parser, or real read path; return `unconfirmed` explicitly when the target has no native validator |

Statuses are Implemented, Partial, Planned, Unsupported, or Unverified. Implemented
Confirm support can still return `confirmed` or `unconfirmed`, as described by each
Agent profile.

## Current targets

| Agent | Read | Write | Artifact | Confirm |
| --- | --- | --- | --- | --- |
| [Claude Code](claude-code.md) | Implemented | Implemented | Implemented | Implemented |
| [Codex](codex.md) | Implemented | Implemented | Implemented | Implemented |
| [Grok Build (`grok`)](grok.md) | Partial | Partial | Partial | Unverified |
| [OpenClaw](openclaw.md) | Implemented | Implemented | Implemented | Implemented |
| [Hermes](hermes.md) | Implemented | Implemented | Implemented | Implemented |
| [Antigravity / Agy](antigravity.md) | Implemented | Implemented | Implemented | Implemented |

OpenClaw / Hermes Artifact covers workspace plus an installable aggregate
(`compatible-bundle` / thin `skill-plugin`). Each profile records the official
surface and its Canonical mapping boundary.
