# Why Jue?

A teammate runs a handoff command in Claude Code. You need the same rule, reviewer and tool connection in Codex. Which files should you maintain? What happens when the team changes a requirement?

1. **Discover** the existing Agent files and [preview their import](./discover-assets.md). Check where the original lives and who maintains it.
2. **Compose** instructions, rules, commands, skills, subagents, hooks and MCP settings in a [team preset](./creating-a-preset.md). Keep project differences in `jue.config.js`.
3. **Adapt** to each Agent with an adapter. [Compare native output](../agents/index.md#outputs). A Claude rule becomes part of Codex instructions. Check each conversion warning before writing.
4. **Sync** project changes through version control and preset dependency updates. Preview and apply again on each device. [Personal sync](./cross-device-sync.md) carries selected skills and attachments.

An [Extension](../developer/extensions.md) can add an adapter or register a namespaced capability with a schema, loader and merge behavior. Check which adapters actually consume it before sharing a preset.

## How one skill travels

1. [Discover](./discover-assets.md) · Locate a project or personal skill and preview the destination files.
2. [Capture](./migration.md) · Keep long-lived assets in `.agents/` for review alongside code. For a quick trial, [convert directly](./getting-started.md).
3. [Compose](./presets.md) · Package related assets as a preset. Local directories and published npm packages share a schema, so projects can supply just their differences.
4. [Verify](./agent-quickstarts.md) · An adapter translates between Jue’s shared format and one Agent’s native files. Check the diff, then verify the skill and its references in the target session.
