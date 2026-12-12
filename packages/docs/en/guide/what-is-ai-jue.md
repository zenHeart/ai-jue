# What is Jue?

Jue turns rules, commands, skills, and configuration scattered across Agents into
one reusable asset source, then adapts it to Claude Code, Codex, Grok Build, OpenClaw,
or Hermes. You maintain one source; Jue validates, converts, and generates
target-native files.

## Three real scenarios

1. **Adapt to a new Agent:** extract assets from an existing `.claude/` directory
   and generate Codex configuration.
2. **Promote to user scope:** write the same assets into multiple Agents' user
   directories for reuse across projects.
3. **Restore on another device:** commit sources and lock data to Git, then rebuild
   with `--frozen` on a new machine.

```text
Existing Agent assets / .ai / Preset
              ↓
             Jue
              ↓
   Target-Agent native Artifacts
```

## Where to start

- Finish a task directly: [copy a Prompt](./start-with-a-prompt.md), no install.
- Adapt existing project assets: [Quick Start](./getting-started.md).
- Reuse across projects: [User Scope and Cross-Project Reuse](./user-scope-and-reuse.md).
- Move to another device: [Cross-Device Sync](./cross-device-sync.md).
- Install built-in workflows: [Official Presets](./presets.md).

## Minimal concepts

- **Capability:** one reusable ability, such as a Skill, Rule, or MCP server.
- **Preset:** a versionable, composable, distributable capability collection.
- **Adapter:** the boundary that converts unified capabilities to one Agent's
  native format.
- **Artifact:** the configuration, Plugin, Bundle, or directory a target Agent
  consumes.

See the [Glossary](../reference/glossary.md) and [Jue MVP](../specs/jue-mvp.md) for
the complete contracts.
