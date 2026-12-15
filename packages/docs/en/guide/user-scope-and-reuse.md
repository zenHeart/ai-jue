# Reuse skills between projects and user directories

Tell `/jue` (Codex `$jue`) “Let me use this project’s review skill in Claude Code across projects. Keep the attachment and show any conflicts first.”

In a new session in another project, ask review to read the marker. To share it with teammates, ask Jue to capture a copy in that project. Check in the project source.

<details><summary>Manual steps</summary>

Start in the [project with a captured skill](./migration.md).

```bash
npx jue apply --skill review --adapter claude --scope user --dry-run
```

After approval, apply and check. Start a new session in another project, confirm the skill comes from `~/.claude/skills/review/` and read `references/check.md`.

```bash
npx jue apply --skill review --adapter claude --scope user
npx jue apply --skill review --adapter claude --scope user --check
```

## Capture one user skill in a project {#capture}

Install the CLI and source adapter in the destination project. List your personal skills and choose one by name. This works for Claude Code and Codex.

```bash
npm install -D ai-jue ai-jue-adapter-claude
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

Review `files` and `conflicts`. Compare and resolve differing files before capture. The project receives `.agents/skills/review/` and the personal copy stays in place.

```bash
npx jue init --from claude --scope user --skill review
```

```bash
npx jue apply --skill review --adapter claude --scope project --dry-run
npx jue apply --skill review --adapter claude --scope project
npx jue apply --skill review --adapter claude --scope project --check
```

Open a fresh project session and check which copy the Agent finds. For another device, [choose which personal skill to publish](./cross-device-sync.md).

</details>
