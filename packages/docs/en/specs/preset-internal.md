# jue-preset-internal Specification

> Status: Draft
> Version: 1.0.0

## 1. Positioning and boundary

`jue-preset-internal` serves ai-jue repository governance, bootstrap, release
discipline, and architecture constraints only. General engineering abilities
belong in `jue-preset-base`.

## 2. Minimal directory

```text
jue-preset-internal/
├── AGENTS.md
├── commands/   # as needed
├── rules/      # as needed
├── skills/     # as needed
├── hooks/      # as needed
└── tools/      # target-private escape hatch
```

Command metadata lives in `commands/*/prompt.md` frontmatter.

## 3. Self-bootstrap runbook

The root `jue.config.js` selects `presets: ["internal"]`. This private workspace preset composes the base preset and adds repository rules and skills. Edit these sources, then run the locally built CLI from the repository root.

```bash
npm ci
npm run build
npm run bootstrap -- --dry-run
```

Review the preview, then run `npm run bootstrap` and `npm run bootstrap -- --check`. For a single Agent, use `npx jue apply --adapter codex` with the same preview and check options.

Keep the generated root `AGENTS.md` in Git so a new checkout has instructions immediately. Agent-specific output stays local. `npm run smoke-apply` regenerates the root instructions in isolation and checks that a second pass has no changes.

## 4. Evolution policy

- Keep internal repository-specific and minimal.
- Justify every new rule with governance value.
- Internal rules directly use public Architecture and Specification semantics.
