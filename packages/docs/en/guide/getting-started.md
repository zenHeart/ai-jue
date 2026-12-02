# CLI Quick Start

This page is for users who need project-level installation, multi-Agent synchronization, and CI integration. If you only want to finish a task first, [start with a Prompt](./start-with-a-prompt.md). The commands and configuration below belong to the advanced path.

For asset management, cross-device synchronization, migration, and diagnostics, continue to [Daily Workflows](./daily-workflows.md).

## 1. Installation

Install Jue, the base Preset, and the Adapter for your target. This example uses Claude Code:

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
```

## 2. Initialization

Run the initialization command in the project root:

```bash
npx jue init
```

The command asks whether to create configuration, which Preset to use, and whether to create a `.ai/` directory. Existing configuration is preserved. Initialization always creates `ai.config.js`: ESM projects use `export default`, while other projects typically use `module.exports`.

## 3. Select the target

Declare the Preset, Extension, and target Artifact:

```js
module.exports = {
  presets: ["base"],
  extensions: ["ai-jue-adapter-claude"],
  targets: {
    claude: { artifact: "project" },
  },
};
```

The Preset and `.ai/` provide target-independent Capabilities. `targets.<target>.artifact` uses an Artifact ID declared by Adapter metadata. Target-specific options belong under `tools.<target>`.

## 4. Preview, check, and apply

```bash
# Show the proposed target files without writing
npx jue apply --adapter claude --dry-run

# Check drift and target status before committing or in CI
npx jue apply --adapter claude --check

# Write the Artifact after reviewing the diff
npx jue apply --adapter claude

# Inspect links, Extensions, and target readiness
npx jue inspect --diagnostics
```

`--dry-run` is the human review point and always performs zero writes. `--check` is a repeatable quality gate and returns a non-zero status for drift, conflicts, authorization, or confirmation problems. A real `apply` writes atomically and invokes the Adapter's native confirmation path.

## 5. Add more Agents

Install the other Adapters, add them to `extensions` and `targets`, then preview all targets:

```bash
npm install -D ai-jue-adapter-codex ai-jue-adapter-openclaw
npx jue apply --all --dry-run
```

The same Canonical DSL is converted for each target Artifact. See the [Agent support profiles](../agents/) for each target's mapping boundaries and implemented capabilities.

## Create a Preset

`jue create-preset` is deprecated and scheduled for removal in the next major release. New projects should use the core `jue init`, `jue apply`, and `jue inspect` workflow. For Preset authoring, follow [Creating a Preset](./creating-a-preset.md).
