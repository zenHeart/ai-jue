# Quick Start: Adapt Existing Assets to a New Agent

This page starts from a real project: extract existing Claude Code assets into a
Canonical source, then generate Codex-native configuration. You only need to
review the preview; no internal model knowledge is required.

> Just want to finish a development task? [Copy a Prompt](./start-with-a-prompt.md),
> no installation required.

**Check your source first.** Pick a rule in `.claude/rules/` or a skill in `.claude/skills/` that you can recognize in Codex. If your Claude Code project only has a root `CLAUDE.md`, the published Claude adapter (2.3.0) identifies project layout by its `.claude/` directory. Create that empty directory, then preview again. Continue when the preview reports at least one file. A new project without assets can [start with the official workflows](./presets.md#install-base).

## 1. Install

From the project root, install Jue, the base Preset, and the source and target
Adapters:

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
```

## 2. Extract existing assets

Preview first. `--dry-run` writes no config, `.ai/`, or target files:

```bash
npx jue init --from claude --dry-run --yes
```

The preview lists sources, files that will be written to `.ai/`, conflicts, and
exclusions. After confirmation, write them:

```bash
npx jue init --from claude --yes
```

This creates a minimal `ai.config.js` and `.ai/`. ESM projects use
`export default`; other projects use `module.exports`. Existing config is never
overwritten.

## 3. Adapt to the target Agent

Preview the files Codex will create or modify:

```bash
npx jue apply --adapter codex --dry-run
```

After reviewing the diff, apply and verify it:

```bash
npx jue apply --adapter codex
npx jue apply --adapter codex --check
npx jue inspect --diagnostics
```

`--dry-run` and `--check` are read-only. A real `apply` writes Artifacts
atomically and invokes the Adapter's native confirmation path. Finally, ask
Codex to read one generated Skill or rule and confirm it can discover it.

## 4. Apply to multiple Agents

Install the other Adapters and add them to `extensions` and `targets` in the
config:

```bash
npm install -D ai-jue-adapter-cursor ai-jue-adapter-openclaw
npx jue apply --all --dry-run
npx jue apply --all
```

A capability statically declared unsupported by one target fails the whole run
by default. After reviewing the impact, skip it explicitly:

```bash
npx jue apply --all --skip-unsupported
```

Skipped capability names and counts appear as structured warnings; all other
errors still fail.

## 5. Apply from a personal asset repository

Assets can live outside the current project. `--config` accepts a config file or
asset-repository directory:

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue apply --config /path/to/asset-repo --adapter codex
```

Presets, `.ai/`, Capabilities, and the lock resolve from the asset repository.
Artifacts still write to the current project.

## Next

- [Promote to user scope and reuse across projects](./user-scope-and-reuse.md)
- [Sync across devices and restore on a new machine](./cross-device-sync.md)
- [Official Presets and built-in asset-operation Skills](./presets.md)
- [Zero-install Prompt experience](./start-with-a-prompt.md)
