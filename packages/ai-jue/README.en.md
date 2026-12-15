# ai-jue

**Define once. Adapt everywhere.**

English · [简体中文](https://github.com/zenHeart/ai-jue/blob/main/packages/ai-jue/README.md)

Find skills, rules and MCP settings across projects and personal directories. Capture them in one maintainable source, compose local and published npm presets with a shared schema, and generate native files for each Agent.

## First time? Start with a prompt

Paste this into Codex or Claude Code, even in an empty folder.

```text
Install Jue and its starter skills for my user account and the current Agent. Identify the OS and whether this is Codex or Claude Code. Download and inspect the matching installer.
On macOS or Linux use https://jue.zenheart.site/install.sh with codex or claude and en. On Windows use https://jue.zenheart.site/install.ps1 with -Agent codex or -Agent claude and -Lang en.
Install missing user-level Node.js and npm and add jue to PATH. Preserve project files and other skills. Show same-name differences first. Verify jue --version and all four skills in a fresh terminal or via the user installation path.
Return here, run jue inspect --assets and suggest one reusable skill and a check. If none fits, ask for a demonstration. Ask before reading history, adding another Agent, installing system tools, publishing or enabling background sync.
```

Open a fresh session. Select `$ai-jue` in Codex or `/ai-jue` in Claude Code and ask “Find one skill worth reusing and show me a preview.”

[Terminal install](https://jue.zenheart.site/en/guide/start-with-a-prompt.html#terminal) · [Everyday requests](https://jue.zenheart.site/en/guide/start-with-a-prompt.html#ask) · [Presets](https://jue.zenheart.site/en/ecosystem/presets.html) · [Plugins](https://jue.zenheart.site/en/ecosystem/plugins.html)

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
