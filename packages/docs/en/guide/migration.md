# Capture project assets in .ai/

[Direct conversion](./getting-started.md) is useful for a trial. To update several Agents from one source, extract assets into `.ai/`. It groups skills, rules and other project content by type for review alongside code.

## 1. Check the extraction scope

Continue in the quickstart project. Install the default preset explicitly so you can review its version in the lockfile.

```bash
npm install -D jue-preset-base
npx jue init --from claude --dry-run --yes
```

Project extraction covers all content recognized by the source adapter. The example skill and its attachment account for two files. Resolve conflicts by comparing the source with `.ai/` and merging the changes you want. To select one personal skill, use [user capture](./user-scope-and-reuse.md#capture).

## 2. Save the source

```bash
npx jue init --from claude --adapter codex --yes
```

Check `.ai/skills/review/SKILL.md` and its `references/check.md`. Initialization creates `ai.config.js` if absent. Review `presets`, `extensions` and `targets` in any existing configuration. Check for sensitive content before committing the source, configuration, dependencies and lockfiles together.

## 3. Generate from the shared source

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

This path reads the configuration and `.ai/`. With the default `base`, the preview also lists four preset skills, `AGENTS.md` and `.codex/hooks.json`. Codex reports degraded support for nine commands. Review [target support](../agents/codex.md) before applying.

For future edits change `.ai/skills/review/`, then preview and apply to each target. Keep the originals until [fresh-session verification](./agent-quickstarts.md) succeeds. To add team defaults, [compose presets](./presets.md).
