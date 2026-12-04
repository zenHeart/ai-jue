# Official Presets

Official Presets package reusable collaboration workflows and asset-operation
capabilities for projects and teams. No installation is required for the first
task: [copy a Prompt](./start-with-a-prompt.md) into the current Agent and start.

## jue-preset-base

`jue-preset-base` supports everyday software development and AI asset management
with four Skills and nine high-frequency commands.

### Four Skills

| Skill | Purpose |
| --- | --- |
| `ai-jue` | One collaboration workflow from intent to verified delivery |
| `jue-extract` | Inventory, redact, and extract existing Agent assets into `.ai/` |
| `jue-sync-local` | Preview, apply, and verify across Agents, projects, or user scope |
| `jue-sync-remote` | Privacy checks, Git synchronization, and frozen restore on a new device |

Skills are the user entry point; CLI and Adapters are the execution layer. Users
describe the outcome while the Skill inventories, previews, confirms, and
verifies. It does not build a second conversion pipeline.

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

### Project-level setup

```bash
npm install -D jue-preset-base
```

See [Quick Start](./getting-started.md) for the complete setup. After installation,
ask in natural language to “organize this project's AI assets”, “sync to Codex”,
or “restore on a new machine”. The matching Skill calls the core commands.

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
