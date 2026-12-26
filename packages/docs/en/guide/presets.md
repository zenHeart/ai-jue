# Combine team presets with project requirements

To share instructions, rules, commands, skills, subagents, hooks and MCP settings, [create a team preset](./creating-a-preset.md) and [compare target previews](./local-preset-development.md). The example below uses `--skill review` to update one skill while preserving other settings.

Tell `/jue` “Use our team review skill. Add a test check for this project and keep the original checklist.”

## Try it in a fresh project {#compose}

Use the [team package](./creating-a-preset.md) next to an empty npm project. Set the skill name to `review` and put `team marker` in `skills/review/references/team.md`. Leave the team copy in its package. Store the project change in `jue.config.js`.

<details><summary>Install the two presets and preview the result</summary>

```bash
npm install -D jue-preset-base ../team
```

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  skills: { review: { prompt: "Check tests. Read references/team.md." } }
}
```

```bash
npx jue apply --skill review --adapter codex --dry-run
npx jue apply --skill review --adapter codex
npx jue apply --skill review --adapter codex --check
```

</details>

Open a fresh session. Ask review for its project check and the line from its team attachment. Edit that attachment in the linked package. The next preview should change only that file.

## Start an empty project with the official preset {#install-base}

In a separate empty project with `package.json`, try Claude Code. Review the preview before writing.

**Upgrading an existing project?** Back up `jue.config.js` and review the combined preset and project values. A project apply keeps omitted Claude Code subagents and commands. Check retained copies in the preview. When a name conflicts with local content, compare both versions in a separate workspace. [Review ownership](../reference/cli/workflow.md#copy-ownership).

In the file list, `+ create` adds a file, `~ update` changes it and `- delete` removes it.

```bash
npm install -D jue-preset-base
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
```

If the preview matches your intent, apply and check the result.

```bash
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

Open a new Claude Code session and type `/jue` followed by “Preview which skills I could use in Codex.” See the [preset catalog](../ecosystem/presets.md) and [discovery checks](./agent-quickstarts.md#jue-skill).
