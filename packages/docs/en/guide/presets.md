# Official Presets

Official Presets package reusable collaboration workflows for projects and teams. You do not need to install a package for your first task: [copy a Prompt](./start-with-a-prompt.md) into your current Agent and start.

## jue-preset-base

`jue-preset-base` supports everyday software development with one `ai-jue` Skill and seven high-frequency commands: implement, fix, explain, refactor, review, test, and document.

### Try it first

- [Implement a feature](./start-with-a-prompt.md#_1-implement-a-feature)
- [Fix a defect](./start-with-a-prompt.md#_2-fix-a-defect)
- [Review code before merge](./start-with-a-prompt.md#_3-review-code-before-merge)
- [Understand an unfamiliar project](./start-with-a-prompt.md#_4-understand-an-unfamiliar-project)

Each Prompt works on its own. No project setup is required.

### Project-level setup

Install the base Preset when every project session should start with the same workflow, or when the same capabilities must reach several Agents:

```bash
npm install -D jue-preset-base
```

See the [CLI Quick Start](./getting-started.md) for the complete setup.

### Included capabilities

| Capability | Purpose |
| --- | --- |
| `ai-jue` Skill | One collaboration workflow from intent to verified delivery |
| `impl` | Implement a feature |
| `fix` | Fix a defect |
| `review` | Review code |
| `refactor` | Refactor while preserving behavior |
| `explain` | Explain code and call paths |
| `test` | Add tests |
| `doc` | Write documentation |

## jue-preset-internal (repository-only)

`jue-preset-internal` governs the `ai-jue` repository itself, including bootstrap and release constraints. It is not a general-purpose public Preset.

- `base` provides reusable engineering capabilities.
- `internal` provides repository governance and release constraints.

## Combine Presets

Advanced users can combine Presets in `ai.config.js`:

```javascript
// ai.config.js
export default {
  presets: ['base', 'team']
}
```

`ai-jue` loads the array in order and merges later configuration with earlier entries.
