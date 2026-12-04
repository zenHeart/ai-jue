# Agent Support Profiles

This section records official target surfaces, intended Jue mappings, and
current implementation. It does not redefine the [Canonical
model](../specs/canonical-model.md) or [Extension](../architecture/index.md)
protocols.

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
| [Cursor](cursor.md) | Implemented | Implemented | Implemented | Implemented |
| [OpenClaw](openclaw.md) | Implemented | Implemented | Implemented | Implemented |
| [Hermes](hermes.md) | Implemented | Implemented | Implemented | Implemented |
| Antigravity / Agy | Unverified | Unverified | Unverified | Unverified |

OpenClaw / Hermes Artifact covers workspace plus an installable aggregate
(`compatible-bundle` / thin `skill-plugin`). Each profile records the official
surface and its Canonical mapping boundary.

Antigravity / Agy has no repository Adapter or native read/write confirmation
evidence yet. Capability verification follows
[Issue #30](https://github.com/zenHeart/ai-jue/issues/30). An `agy` CLI session
does not replace Adapter Read, Write, Artifact, or Confirm evidence.
