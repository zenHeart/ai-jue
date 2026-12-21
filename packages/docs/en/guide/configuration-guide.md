# Choose a source and override project fields

Use standard skills directly. Add `jue.config.js` to [compose presets](./presets.md). npm package `jue-preset-base` can be selected as `"base"`.

Jue expands nested dependencies before each preset, then processes `presets` in order, explicit `capabilities`, original project assets in `.agents/`, user text in the root `AGENTS.md` and inline fields in `jue.config.js`. Objects merge by key, later arrays and scalars win, and global instructions append. An inline body keeps inherited attachments. Different independent copies with the same ID require a source decision.

To sync only skills, omit `hooks`, `rules`, `commands` and `agents` and check that your presets also supply only skills. Jue skips empty source directories. Explicit sections synchronize the corresponding Claude Code Markdown files as a set and replace the corresponding Hooks settings in Claude Code and Codex. Even `{}` can clear existing entries. Review deletions and updates with `--dry-run` first.

## Separate source and destination

Run these in the destination project. Replace `../project` with the source project containing installed dependencies. Jue resolves configuration, presets and `.agents/` there and writes Claude Code files here.

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```

## Run project commands in VS Code

Open the command palette in a trusted local project. The repository’s VS Code extension uses the project installation of `ai-jue` when available and its bundled version for an empty project. Make sure VS Code can find Node.js on `PATH`.

1. Run **ai-jue: Initialize**, choose a preset and installation option in the task terminal, then review the generated `jue.config.js`.
2. Run **ai-jue: Apply Configuration** and check the target files listed in the terminal.
3. Run **ai-jue: Check Updates** to check for drift. This runs `apply --check`. Exit code 3 means changes are pending.
