# Agent Support Profiles

This section records official target surfaces, intended Jue mappings, and
current implementation. It does not redefine the [Canonical
model](../specs/canonical-model.md) or [Extension](../architecture/index.md)
protocols.

## Where does each part of a preset go? {#outputs}

Use the [team handoff preset](../guide/creating-a-preset.md) to compare project files. OpenClaw and Hermes use workspace output. Paths show what Jue generates. Verify native discovery, event execution and service connections separately.

### Project support matrix {#matrix}

Each cell pairs the Adapter declaration with the file containing that part of the example after apply and check. **Supported** requires a matching output. **Degraded** can transform or omit a value. **Unsupported** stops the batch with exit 2. Instructions are checked separately. For Hermes, accept the omissions before using `--skip-unsupported` and [check the service key](./hermes.md#mcp).

<!-- adapter-matrix:start -->
| Agent | Artifact | Instructions | Rules | Commands | Skills | Agents | Hooks | MCP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Code | project | `CLAUDE.md` | Supported<br>`.claude/rules/evidence.md` | Supported<br>`.claude/commands/handoff.md` | Supported<br>`.claude/skills/review/references/team.md` | Supported<br>`.claude/agents/verifier.md` | Supported<br>`.claude/settings.json` | Supported<br>`.mcp.json` |
| Codex | project | `AGENTS.md` | Degraded<br>`AGENTS.md` | Degraded<br>`.agents/skills/jue-command-handoff/SKILL.md` | Supported<br>`.agents/skills/review/references/team.md` | Supported<br>`.codex/agents/verifier.toml` | Supported<br>`.codex/hooks.json` | Degraded<br>omitted |
| grok | project | Unsupported | Unsupported | Unsupported | Supported<br>`.agents/skills/review/references/team.md` | Unsupported | Unsupported | Unsupported |
| Hermes | workspace | `MEMORY.md` | Unsupported | Degraded<br>omitted | Supported<br>`skills/general/review/references/team.md` | Degraded<br>omitted | Unsupported | Supported<br>`config.yaml` |
| OpenClaw | workspace | `AGENTS.md` | Degraded<br>omitted | Degraded<br>omitted | Supported<br>`skills/review/references/team.md` | Degraded<br>omitted | Supported<br>`hooks/SessionStart/handler.js` | Degraded<br>omitted |
| Antigravity / Agy | project | `AGENTS.md` | Supported<br>`.agents/rules/evidence.md` | Degraded<br>`.agents/skills/handoff/SKILL.md` | Supported<br>`.agents/skills/review/references/team.md` | Supported<br>`.agents/agents/verifier.md` | Supported<br>`.agents/hooks.json` | Supported<br>`.agents/mcp_config.json` |
| WorkBuddy | project | `.codebuddy/CODEBUDDY.md` | Supported<br>`.codebuddy/rules/evidence.md` | Supported<br>`.workbuddy/commands/handoff.md` | Supported<br>`.workbuddy/skills/review/references/team.md` | Supported<br>`.workbuddy/agents/verifier.md` | Degraded<br>`.workbuddy/settings.json` | Degraded<br>`.mcp.json` |
<!-- adapter-matrix:end -->

### Operation evidence

Observed write evidence means a matching file after the project apply/check fixture, not a native invocation or semantic round trip. Omitted means the degraded sample produced no matching file. Not applicable refers to the unsupported write in this sample. Read and round trip are fixture-level evidence: both existing equality tests must pass in a fresh run of the corresponding Adapter contract file for the default project or workspace Artifact. This is not exhaustive capability coverage. Missing suites are unverified; failed, skipped, missing or duplicate required assertions fail generation. Retirement and restoration mark only the existing CLI project fixtures: commands, named MCP services, agents, rules and hooks for Claude Code; commands and named MCP services for WorkBuddy. These do not establish shared-asset retirement rights or native consumption. Other Adapters and native consumption remain unverified.

<!-- adapter-evidence:start -->
| Agent | Artifact | Read | Write (file) | Round trip | Retire | Restore | Native consumption |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Claude Code | project | Fixture verified | Observed: Instructions, Rules, Commands, Skills, Agents, Hooks, MCP | Fixture verified | Fixture verified | Fixture verified | Unverified |
| Codex | project | Fixture verified | Observed: Instructions, Rules, Commands, Skills, Agents, Hooks<br>Omitted: MCP | Fixture verified | Unverified | Unverified | Unverified |
| grok | project | Fixture verified | Observed: Skills<br>Not applicable: Instructions, Rules, Commands, Agents, Hooks, MCP | Fixture verified | Unverified | Unverified | Unverified |
| Hermes | workspace | Fixture verified | Observed: Instructions, Skills, MCP<br>Omitted: Commands, Agents<br>Not applicable: Rules, Hooks | Fixture verified | Unverified | Unverified | Unverified |
| OpenClaw | workspace | Fixture verified | Observed: Instructions, Skills, Hooks<br>Omitted: Rules, Commands, Agents, MCP | Fixture verified | Unverified | Unverified | Unverified |
| Antigravity / Agy | project | Fixture verified | Observed: Instructions, Rules, Commands, Skills, Agents, Hooks, MCP | Fixture verified | Unverified | Unverified | Unverified |
| WorkBuddy | project | Fixture verified | Observed: Instructions, Rules, Commands, Skills, Agents, Hooks, MCP | Fixture verified | Fixture verified | Fixture verified | Unverified |
<!-- adapter-evidence:end -->

[Review Codex rule and command conversion](../guide/local-preset-development.md). [WorkBuddy desktop connectors](../guide/migration.md#workbuddy) require user scope. [Grok Build](./grok.md) shares skill directories with Codex.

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
