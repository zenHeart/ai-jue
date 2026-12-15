# Find assets worth reusing

[Install Jue](./start-with-a-prompt.md) for `--assets` and `--sessions`.

Pick a skill with a result you can recognize. For example, `review` reads a project checklist that should survive a change of Agent. Note its name, directory and a harmless detail from an attachment.

## Let your current Agent look for leads

In a project with the updated base preset, ask `ai-jue` to “turn repeated checks in this project into a skill for Claude Code and preview it first.” Use the first command for files alone and the second when you want to mine local history.

```bash
jue inspect --assets
jue inspect --assets --sessions
```

Use `--adapter codex` to identify the current Agent explicitly. The CLI lists project and home markers and skill names. The skill offers compatibility with other detected Agents. Home writes and remote publication need separate approval.

Session analysis runs locally on request. Codex and Claude Code records are matched by working directory against this project and its subdirectories. With no project match, Jue looks for personal sessions started in the home directory. Other projects and unattributed records are excluded. Results contain scope, counts, predefined topics and potential skill matches. Each client contributes at most 64 files, limited to the first 64 KiB each. `partial` indicates incomplete results.

Repeated topics are leads. Your Agent drafts a skill from verified steps. The suggested sources are `.ai/skills/` for project work and `~/.ai-jue/.ai/skills/` for personal work. Review the instructions and attachments before saving them. Raw conversations stay local.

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

The first preview reports extraction counts and conflicts. The second lists pending Codex changes. An up-to-date target can have zero changes. The Claude 2.3.0 adapter detects a project by `.claude/`. If you only have a root `CLAUDE.md`, create an empty `.claude/` first.

## Pick one personal skill

```bash
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

The first command lists user skill names. Substitute one for `review`. The second returns `files` and `conflicts`. Use `codex` in place of `claude` to read Codex user skills.

Check attachments for credentials, private paths and business data. Share only reviewed, reusable content. Next, [adapt directly](./getting-started.md), [capture recognized project assets](./migration.md) or [import the selected user skill](./user-scope-and-reuse.md#capture).
