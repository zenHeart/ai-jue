# Reuse skills between projects and user directories

## Take one skill with you

With the [user installer](./start-with-a-prompt.md), preview capturing a project skill, remove `--dry-run` to save it, then preview its use in Codex across projects. Approve each write separately. Repeat the second command with `--check` to verify the files.

```bash
jue init --from claude --skill review --dry-run
jue apply --skill review --adapter codex --scope user --dry-run
```

Add `--destination user` to the first command for a personal source at `~/.ai-jue/.ai/skills/`. Then add `--config "$HOME/.ai-jue"` to the second. For project-only use, omit `--scope user`. Differing files require review. The following full configuration workflow is for projects managed as a whole.

Use project scope for skills that travel with a repository. Use user scope for personal skills across projects. To reuse assets in just one other project, [point it at the source directory](./configuration-guide.md) and leave your user directory alone.

## Promote project content on this machine

Preview from the [configured source project](./migration.md). `--scope user` changes the destination for the full target configuration. Review creates, updates and deletions, including other skills, commands, hooks and personal settings. Prepare a separate, smaller source first if you want only a subset.

```bash
npx jue apply --adapter claude --scope user --dry-run
```

After approval, apply and check. Start a new session in another project, confirm the skill comes from `~/.claude/skills/review/` and read `references/check.md`.

```bash
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

## Capture one user skill in a project {#capture}

Install the CLI and source adapter in the destination project. List your personal skills and choose one by name. This works for Claude Code and Codex.

```bash
npm install -D ai-jue ai-jue-adapter-claude
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

Review `files` and `conflicts`. Compare and resolve differing files before capture. The project receives `.ai/skills/review/` and the personal copy stays in place.

```bash
npx jue init --from claude --scope user --skill review
```

In a configured project, preview below. For a new project, initialize using the [official preset example](./presets.md#install-base) and review all included assets.

```bash
npx jue apply --adapter claude --scope project --dry-run
npx jue apply --adapter claude --scope project
npx jue apply --adapter claude --scope project --check
```

Open a fresh project session and check which copy the Agent finds. For another device, [choose which personal skill to publish](./cross-device-sync.md).
