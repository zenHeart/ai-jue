# Use a Claude Code skill directly in Codex

First time here? [Paste a setup prompt](./start-with-a-prompt.md) to install Jue for your account.

Switch Agents in one project and verify a skill with an attachment. Jue reads recognized assets in the source project. The preview shows exactly which files would change.

In Claude Code, ask `/jue` “Preview using my review skill and its checklist in Codex. Keep the originals.” In Codex, select `$jue` and ask the same. Check the paths, approve the changes and open a fresh Codex session. Ask review for the marker in its checklist.

<details><summary>Try the complete example manually</summary>

## 1. Choose a skill

Use Node.js 22.12+ and npm from a project root with `package.json`. To reproduce the example, run `npm init -y` in an empty directory and create the two files below. For an existing skill, substitute its name and attachment.

`.claude/skills/review/SKILL.md`

```md
---
name: review
description: Read the project checklist
---
Read references/check.md and return the marker.
```

`.claude/skills/review/references/check.md`

```text
test marker
```

## 2. Preview the destination

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

In the clean example, expect just these two files. In an existing project review the full list, especially scripts, hooks and MCP settings.

```text
.agents/skills/review/SKILL.md
.agents/skills/review/references/check.md
```

## 3. Apply and verify in a fresh session

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

Exit code 0 from `--check` means the files match. Start a fresh Codex session here, type `$`, choose the project’s `review` and ask for the attachment marker. Expect `test marker` in this example. If it is missing, [check the workspace, skill path and loading state](./agent-quickstarts.md).

## 4. Update the original

Change the text in `.claude/skills/review/references/check.md` to `test marker v2`. Repeat the preview. Expect only `.agents/skills/review/references/check.md` to change. Apply and check again. Ask a fresh Codex session for the marker without giving it the answer. Compare it with the new text in the original.

</details>

Keep editing the Claude source for direct conversion. To maintain an original in another project, [capture the skill](./migration.md). For team-owned skills see [preset composition](./presets.md).
