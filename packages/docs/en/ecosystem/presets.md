# Preset catalog

One npm preset combines instructions, rules, commands, skills, subagents, hooks and MCP settings. [Compare target outputs](../guide/local-preset-development.md), then choose [a plugin or project files](./plugins.md). An [Extension](../developer/extensions.md) can add a target or a namespaced capability.

## Official starter preset · jue-preset-base

[Install](../guide/start-with-a-prompt.md) and use the `jue` entry capability to describe the outcome. Choose `$jue` in Codex or `/jue` in Claude Code. Jue loads the instructions for [discovery](../guide/discover-assets.md), [reuse](../guide/user-scope-and-reuse.md) or [sync](../guide/cross-device-sync.md) on demand, then manages project context, rules, commands, skills, subagents, hooks and MCP settings through the same workflow.

The package includes the CLI and both Adapters. [Selecting the entire preset](../guide/presets.md#install-base) also loads project instructions and nine commands.

## Team presets · from a local folder to npm

Keep shared checklists in a package and project-specific edits in each project. To try a preset of your own called `jue-preset-team`, [create a local package](../guide/creating-a-preset.md) and [compose it with the starter](../guide/presets.md#compose). The names `base` and `team` stand for `jue-preset-base` and `jue-preset-team`. Both use [the same schema and layout](../reference/preset-manifest.md).

Ask the skill to read both the project instructions and team checklist in a fresh session before [sharing the package](../guide/local-preset-development.md).
