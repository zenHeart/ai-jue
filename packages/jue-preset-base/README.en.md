# jue-preset-base

[简体中文](https://github.com/zenHeart/ai-jue/blob/main/packages/jue-preset-base/README.md) · English

The official preset bundles four bilingual skills and nine coding commands for reuse. To convert existing assets directly, start with [the cross-Agent quickstart](https://jue.zenheart.site/en/guide/getting-started.html).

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

## Use it in a new project

From a project with `package.json`, preview the Claude Code files and review them before applying.

```bash
npm install -D jue-preset-base
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

Describe your goal to `/ai-jue`. It selects the relevant skill below.

| Skill | Use |
| --- | --- |
| `jue-extract` | [Capture project skills and rules](https://jue.zenheart.site/en/guide/migration.html) |
| `jue-sync-local` | [Reuse across projects and Agents](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html) |
| `jue-sync-remote` | [Restore on a new device](https://jue.zenheart.site/en/guide/cross-device-sync.html) |
| `ai-jue` | Discover assets and route reuse requests |

Included commands · `impl`, `fix`, `review`, `refactor`, `explain`, `test`, `doc`, `optimize`, `security`.

With a team preset installed, set `presets: ["base", "team"]` in `ai.config.js`. See [the composition example](https://jue.zenheart.site/en/guide/presets.html) · [verify discovery](https://jue.zenheart.site/en/guide/agent-quickstarts.html)

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
