# Why Jue?

You keep a project checklist in a Claude Code skill. Switching to Codex leaves you with a second copy. Your team maintains a shared checklist in another repository. When one changes, which copy should you edit, and which projects should follow?

Jue lets you choose one source to maintain, combine shared and project content, and generate native files for each Agent. A skill can travel with its instructions, scripts and references. See [Agent support](../agents/) for context, rules, subagents, commands, hooks and MCP settings.

## How one skill travels

1. [Discover](./discover-assets.md) · Locate a project or personal skill and preview the destination files.
2. [Capture](./migration.md) · Keep long-lived assets in `.agents/` for review alongside code. For a quick trial, [convert directly](./getting-started.md).
3. [Compose](./presets.md) · Package related assets as a preset. Local directories and published npm packages share a schema, so projects can supply just their differences.
4. [Verify](./agent-quickstarts.md) · An adapter translates between Jue’s shared format and one Agent’s native files. Check the diff, then verify the skill and its references in the target session.

[Sync the shared source](./cross-device-sync.md) to use it on another machine. Keep credentials, sessions and machine-specific settings local.
