# Find assets worth reusing

[Install Jue](./start-with-a-prompt.md), then ask `/jue` (Codex `$jue`) “Which project skill can I reuse in another Agent? Show me one example and its attachments.” To include history, ask for a sanitized draft from repeated checks in local sessions.

Jue first checks this project. If there are no matching sessions it checks sessions started in your home directory. Review the proposed scope and files before saving.

<details><summary>Discovery commands and local history limits</summary>

```bash
jue inspect --assets
jue inspect --assets --sessions
```

Use `--adapter codex` to identify the current Agent explicitly. The CLI lists project and home markers and skill names. The skill offers compatibility with other detected Agents. Home writes and remote publication need separate approval.

Session analysis runs locally on request. Codex and Claude Code records are matched by working directory against this project and its subdirectories. With no project match, Jue looks for personal sessions started in the home directory. Other projects and unattributed records are excluded. Results contain scope, counts, predefined topics and potential skill matches. Each client contributes at most 64 files, limited to the first 64 KiB each. `partial` indicates incomplete results.

Repeated topics are leads. Your Agent drafts a skill from verified steps. The suggested sources are `.agents/skills/` for project work and `~/.agents/skills/` for personal work. Review the instructions and attachments before saving them. Raw conversations stay local.

## Locate the source

| Where you use it | Claude Code | Codex |
| --- | --- | --- |
| Current project | `.claude/skills/` | `.agents/skills/` |
| Across projects | `~/.claude/skills/` | `~/.agents/skills/` |

Check `SKILL.md`, relative references and scripts from the project root. Look in `.claude/rules/` for rules and in `CLAUDE.md` or `AGENTS.md` for context. When names overlap, check the path in the Agent’s skill details before picking a copy.

## What can travel from this project?

Install the CLI and both adapters in a project with `package.json`. These previews read a Claude Code project.

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --dry-run --yes
npx jue apply --from claude --adapter codex --dry-run
```

The first preview reports extraction counts and conflicts. The second lists pending Codex changes. An up-to-date target can have zero changes.

## Pick one personal skill

```bash
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

The first command lists user skill names. Substitute one for `review`. The second returns `files` and `conflicts`. Use `codex` in place of `claude` to read Codex user skills.

Check attachments for credentials, private paths and business data. Share only reviewed, reusable content. Next, [adapt directly](./getting-started.md), [capture recognized project assets](./migration.md) or [import the selected user skill](./user-scope-and-reuse.md#capture).

</details>
