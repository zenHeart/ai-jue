# Find assets worth reusing

For a whole project, use `jue inspect --assets` to find Agent markers and skills. Then use the `init --from claude --dry-run` preview below to read instructions, rules, commands, skills, subagents, hooks and MCP settings. Compare the target apply preview with the [handoff example](./local-preset-development.md).

[Install Jue](./start-with-a-prompt.md), then ask `/jue` (Codex `$jue`) “Which project skill can I reuse in another Agent? Show me one example and its attachments.” To include history, ask for a sanitized draft from repeated checks in local sessions.

Jue first checks this project. If there are no matching sessions it checks sessions started in your home directory. Review the proposed scope and files before saving.

<details><summary>Discovery commands and local history limits</summary>

```bash
jue inspect --assets
jue inspect --assets --sessions
```

When several Agents share a project, run `jue inspect --assets --adapter agy` and check that `active` is `antigravity`. With `--adapter claude-code`, expect `claude`. This inventory locates sources. Preview what the target can use with `apply --dry-run`.

The CLI lists project and home markers and skill names. The skill offers compatibility with other detected Agents. Home writes and remote publication need separate approval.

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

The first preview lists files to capture and conflicts. The second lists pending Codex changes. If the project only has a root `CLAUDE.md`, look for `AGENTS.md` in the preview. After writing, check a sentence from the original in the target file. Keep project instructions and `@file` imports inside the project. If a path escapes the project, save only the shareable content in a project file and update the reference. If a plugin manifest or root plugin components are present, check the selected source in the preview first.

When a rule applies only to part of your project, check its scope after capture. For example, compare `paths` in `.claude/rules/evidence.md` with `globs` in `.agents/rules/evidence.md`. Compare the body and the YAML fields at the top of commands and subagents too. If only those fields differ, keep both copies and reconcile them before retrying.

If your project lists trusted packages in `extensions`, include both ends of the conversion. The preview above uses `ai-jue-adapter-claude` and `ai-jue-adapter-codex`. For a custom capability, check that the target maps it and compare the actual field after applying. See [Extension selection](../reference/extension-api.md).

Give `--from` one source name, such as `--from claude`. If the project already has a different `AGENTS.md` on first capture, compare both sets of instructions and keep the content you need. Resolve the conflict, then repeat the capture to create `jue.config.js`.

When capturing the same handwritten `AGENTS.md` with `--from codex`, `--from antigravity` or `--from openclaw`, Jue keeps the original file and its final newline. Agy rules and subagents share files with the project library. Capture keeps the originals when their metadata and body match. Check any differences in triggers, text or managed blocks before proceeding.

To maintain the captured files in Jue and send them to Codex, run `jue init --from claude --adapter codex --yes` after previewing. Install the default preset with `npm install -D jue-preset-base` if needed. Then run `jue apply --dry-run` to preview the combined project. For an existing configuration, check the target yourself. If a previous capture selected the wrong package, keep your files, correct the package in `extensions` and the Adapter key in `targets`, then preview again.

When you explicitly select a whole project with `--from`, an empty source stops the command with exit code `1`. Run `jue inspect --assets` at the project root and check the source and file contents before retrying. If the files already match, repeated capture reports that they are up to date and direct conversion with `--check` returns `0`.

## Pick one personal skill

```bash
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

The first command lists user skill names. Substitute one for `review`. The second returns `files` and `conflicts`. Use `codex` in place of `claude` to read Codex user skills.

Check attachments for credentials, private paths and business data. Share only reviewed, reusable content. Next, [adapt directly](./getting-started.md), [capture recognized project assets](./migration.md) or [import the selected user skill](./user-scope-and-reuse.md#capture).

</details>
