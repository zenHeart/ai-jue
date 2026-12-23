# Why Jue?

A teammate runs a handoff command in Claude Code. You need the same rule, reviewer and tool connection in Codex. Which files should you maintain? What happens when the team changes a requirement?

1. **Discover** the existing Agent files and [preview their import](./discover-assets.md). Check where the original lives and who maintains it.
2. **Compose** instructions, rules, commands, skills, subagents, hooks and MCP settings in a [team preset](./creating-a-preset.md). Keep project differences in `jue.config.js`.
3. **Adapt** to each Agent with an adapter. [Compare native output](../agents/index.md#outputs). A Claude rule becomes part of Codex instructions. Check each conversion warning before writing.
4. **Sync** project changes through version control and preset dependency updates. Preview and apply again on each device. [Personal sync](./cross-device-sync.md) carries selected skills and attachments.

An [Extension](../developer/extensions.md) can add an adapter or register a namespaced capability with a schema, loader and merge behavior. Check which adapters actually consume it before sharing a preset.

## What Jue can manage

| What you want to reuse | Capability | Check first |
| --- | --- | --- |
| Project boundaries every session needs | Project context | A fresh session reads the project requirements |
| Constraints every change must follow | Rules | Target path and degradation warning |
| A fixed workflow triggered by one phrase | Commands | Trigger and generated result |
| Repeatable steps and checklists | Skills and attachments | Body, references and source identity |
| A task that needs an independent role | Subagents | Role entry point and permission boundary |
| An automatic action on an event | Hooks | Event, script risk and target configuration |
| An external service an Agent can call | MCP | Service address, permissions and credential boundary |

## How a capability travels

1. [Discover](./discover-assets.md) · Locate the originals and attachments in a project or user directory and preview the destination files.
2. [Capture](./migration.md) · Keep a long-lived capability in its appropriate directory for review alongside code. For a quick trial, [convert directly](./getting-started.md).
3. [Compose](./presets.md) · Package related capabilities as a preset. Local directories and published npm packages share a schema, so projects can supply just their differences.
4. [Adapt](./local-preset-development.md) · An adapter translates between Jue’s shared format and each Agent’s native files. Preview each target and its degradation warnings.
5. [Verify](./agent-quickstarts.md) · Check the diff and source first, then verify that the target session actually reads the capability.
