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

Start a fresh Claude Code session in the project and ask it to use the `ai-jue` skill to review a change. Verify it finds `.claude/skills/ai-jue/SKILL.md` and follows its instructions. If the check reports drift, preview again. If the files exist but the session cannot find the skill, check which project the session opened. For other targets, see [paths by Agent](./agent-quickstarts.md).

## What the npm package installs

The published `jue-preset-base@1.2.0` includes the `ai-jue` collaboration skill and nine coding commands. For example, open the project in Claude Code and use `/review` on a diff, or ask the `ai-jue` skill to plan and verify a change.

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
