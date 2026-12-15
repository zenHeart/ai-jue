# ai-jue

**Define once. Adapt everywhere.**

English · [简体中文](https://github.com/zenHeart/ai-jue/blob/main/packages/ai-jue/README.md)

Find skills, rules and MCP settings across projects and personal directories. Capture them in one maintainable source, compose local and published npm presets with a shared schema, and generate native files for each Agent.

## First time? Start with a prompt

[Copy the setup prompt](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) for Codex or Claude Code. The 2.7.0 CLI and 1.4.0 base preset provide a user-level installer and four skills. Once installed, ask “Which of my project skills could I use in another Agent? Preview one.”

## Use a Claude Code skill directly in Codex

Use Node.js 22.12+ and npm in a project with `package.json` and `.claude/skills/review/`. Starting from scratch? [Create a skill with an attachment](https://jue.zenheart.site/en/guide/getting-started.html).

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

Review every planned file. The example produces `.agents/skills/review/SKILL.md` and its `references/check.md`.

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

Exit 0 from `--check` means the files match. In a fresh Codex session here, type `$` to find `review` and invoke it to read the attachment marker.

## What next?

| Scenario | Action |
| --- | --- |
| Unsure what is reusable | [Find project files and personal skills](https://jue.zenheart.site/en/guide/discover-assets.html) |
| Share maintenance | [Capture assets in `.ai/`](https://jue.zenheart.site/en/guide/migration.html) |
| Overlapping skills | [Compose presets and verify overrides](https://jue.zenheart.site/en/guide/presets.html) |
| Reuse across projects or import one skill | [Choose user or project scope](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html) |
| Switch computers | [Sync personal skills through a private Git repository](https://jue.zenheart.site/en/guide/cross-device-sync.html) |
| A skill is missing | [Check native discovery](https://jue.zenheart.site/en/guide/agent-quickstarts.html) |

[GitHub](https://github.com/zenHeart/ai-jue) · [MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
