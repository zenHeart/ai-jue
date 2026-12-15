# jue-preset-base

[简体中文](https://github.com/zenHeart/ai-jue/blob/main/packages/jue-preset-base/README.md) · English

The official preset bundles four bilingual skills and nine coding commands for reuse. To convert existing assets directly, start with [the cross-Agent quickstart](https://jue.zenheart.site/en/guide/getting-started.html).

## First time? Start with a prompt

[Copy the setup prompt](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) for Codex or Claude Code. The 2.7.0 CLI and 1.4.0 base preset provide a user-level installer and four skills. Once installed, ask “Which of my project skills could I use in another Agent? Preview one.”

## Use it in a new project

From a project with `package.json`, preview the Claude Code files and review them before applying.

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

Type `/jue-` or `/ai-jue` in a fresh Claude Code session to find these skills.

| Skill | Use |
| --- | --- |
| `jue-extract` | [Capture project skills and rules](https://jue.zenheart.site/en/guide/migration.html) |
| `jue-sync-local` | [Reuse across projects and Agents](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html) |
| `jue-sync-remote` | [Restore on a new device](https://jue.zenheart.site/en/guide/cross-device-sync.html) |
| `ai-jue` | Discover assets and route reuse requests |

Included commands · `impl`, `fix`, `review`, `refactor`, `explain`, `test`, `doc`, `optimize`, `security`.

With a team preset installed, set `presets: ["base", "team"]` in `ai.config.js`. See [the composition example](https://jue.zenheart.site/en/guide/presets.html) · [verify discovery](https://jue.zenheart.site/en/guide/agent-quickstarts.html)

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
