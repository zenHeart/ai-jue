# Preset catalog

A preset is an npm package of reusable skills, rules and commands. Choose the content here, then choose [a plugin or project files](./plugins.md) for your Agent.

## Official starter preset · jue-preset-base

[Install for your user account](../guide/start-with-a-prompt.md). Select `$ai-jue` in Codex or type `/ai-jue` in Claude Code. Ask “Take this project’s review skill and checklist to my other projects.” The entry skill picks the relevant workflow.

| Included skill | When to use it |
| --- | --- |
| `ai-jue` | [Describe your goal](../guide/start-with-a-prompt.md#ask), from inventory to verification |
| `jue-extract` | [Discover and extract](../guide/discover-assets.md), compare duplicates and draft a skill |
| `jue-sync-local` | [Reuse locally](../guide/user-scope-and-reuse.md), combine presets and adapt to another Agent |
| `jue-sync-remote` | [Share and sync between devices](../guide/cross-device-sync.md), resolve conflicts and restore |

For [one project](../guide/presets.md#install-base) run `npm install -D jue-preset-base`. Its dependencies include the CLI and adapters for Claude Code and Codex. The full project preset also provides nine coding commands. See the [npm package](https://www.npmjs.com/package/jue-preset-base).

## Team presets · from a local folder to npm

Keep shared checklists in a package and project-specific edits in each project. To try a preset of your own called `jue-preset-team`, [create a local package](../guide/creating-a-preset.md) and [compose it with the starter](../guide/presets.md#compose). The names `base` and `team` stand for `jue-preset-base` and `jue-preset-team`. Both use [the same schema and layout](../reference/preset-manifest.md).

Ask the skill to read both the project instructions and team checklist in a fresh session before [sharing the package](../guide/local-preset-development.md).
