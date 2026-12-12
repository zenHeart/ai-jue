# Official Presets

Official Presets package reusable collaboration workflows and asset-operation
capabilities for projects and teams. No installation is required for the first
task: [copy a Prompt](./start-with-a-prompt.md) into the current Agent and start.

## Install the workflows in a new project {#install-base}

This example uses Claude Code. Run it in a project with a `package.json` and start with one target.

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
```

Review the project files in the preview. Once the paths and contents look right, apply them and check for drift.

```bash
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

Start a fresh Claude Code session in this project and type `/jue-`. The command picker should offer `jue-extract`, `jue-sync-local`, and `jue-sync-remote`. Type `/ai-jue` to find the collaboration skill. If a skill is missing, run `npm ls jue-preset-base` to check the installed version and confirm that Claude Code opened the directory where you ran `apply`. For other targets, see [how each Agent loads the four skills and what was verified](./agent-quickstarts.md#four-skills).

## What the npm package installs

`jue-preset-base@1.3.0` includes four bilingual skills and nine coding commands. Pick the skill that matches what you want to do.

| My task | Skill | Try asking |
| --- | --- | --- |
| Develop or review a change | `ai-jue` | “Review this diff and show how to verify the most important finding.” |
| Collect reusable rules and skills from a project | `jue-extract` | “Inventory this project's Claude assets and preview what would go into `.ai/`.” |
| Reuse assets with another Agent or in another local project | `jue-sync-local` | “Preview which files would change if I applied these skills to Codex.” |
| Restore assets on another device | `jue-sync-remote` | “Check that the assets in my repository are safe to share and list the steps to restore their locked versions on a new machine.” |

### Nine commands

| Command | Purpose |
| --- | --- |
| `impl` | Implement a feature |
| `fix` | Fix a defect |
| `review` | Review code |
| `refactor` | Refactor while preserving behavior |
| `explain` | Explain code and call paths |
| `test` | Add tests |
| `doc` | Write documentation |
| `optimize` | Optimize an implementation |
| `security` | Check security risks |


## jue-preset-internal (repository-only)

`jue-preset-internal` governs the `ai-jue` repository itself, including bootstrap
and release constraints. It is not a general-purpose public Preset.

- `base` provides reusable engineering capabilities.
- `internal` provides repository governance and release constraints.

## Combine Presets

```js
// ai.config.js
export default {
  presets: ["base", "team"],
};
```

`ai-jue` loads the array in order and merges later configuration with earlier
entries.
