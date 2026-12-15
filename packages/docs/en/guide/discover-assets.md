# Find assets worth reusing

Pick a skill with a result you can recognize. For example, `review` reads a project checklist that should survive a change of Agent. Note its name, directory and a harmless detail from an attachment.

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
