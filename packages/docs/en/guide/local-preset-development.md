# What changes when two Agents use one preset?

Start in an empty CommonJS project with a `package.json` beside the [team preset](./creating-a-preset.md). Run these commands in the consuming project. Use a copy if you already have configuration.

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex ../team
npm ls jue-preset-team
```

**`jue.config.js`**

```js
module.exports = {
  presets: ["team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]
}
```

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

## Compare the preview before writing

| Team requirement | Claude Code | Codex |
| --- | --- | --- |
| Project instructions | `CLAUDE.md` | `AGENTS.md` |
| Rule | `.claude/rules/evidence.md` | `AGENTS.md` → `Rule: evidence` |
| Command | `.claude/commands/handoff.md` | `.agents/skills/jue-command-handoff/SKILL.md` + `agents/openai.yaml` |
| Skill + checklist | `.claude/skills/review/` | `.agents/skills/review/` |
| Subagent | `.claude/agents/verifier.md` | `.codex/agents/verifier.toml` |
| SessionStart hook | `.claude/settings.json` | `.codex/hooks.json` |
| Project MCP | `.mcp.json` → `handbook` | Conversion warning, no project MCP write |

Codex reports `degraded` for rules, commands and MCP. Rules join the instructions, commands become explicitly invoked skills and the handbook service stays out of the project configuration. If you depend on the service, stop at preview and review [Codex scopes and plugin formats](../agents/codex.md). Confirm any change of scope separately.

## Verify updates

Proceed only after accepting the differences and reviewing the hook and MCP configuration.

Check for a server named `handbook` in the project’s `.mcp.json` first. Claude Code, WorkBuddy and Hermes merge fields by name in projects. WorkBuddy and Agy also merge fields in user settings. Switching a local command to HTTP can leave the old `command` and `args` alongside the new URL even when `--check` returns 0. If names collide, stop and compare a copy. Choose a distinct name for the example.

```bash
npx jue apply --adapter claude --adapter codex
npx jue apply --adapter claude --adapter codex --check
```

A zero exit from `--check` means the projected files match. Check and remove the placeholder service from both source and output before opening a fresh session. Ask both Agents to repeat the handoff rule and explicitly invoke the handoff entry point. Verify connectivity and hook execution separately.

npm links the local directory by default. Change `../team/rules/evidence.md` and preview again. Only the Claude rule file and Codex `AGENTS.md` should change. If the preview differs, check `npm ls` and [project overrides](./presets.md#compose). Before distributing, run `npm pack --ignore-scripts` in `team/`, replace `../team` with the resulting `.tgz` path in another empty project and repeat the checks.

If only the project’s own instructions appear, check the [`ai.presets` dependency list](../reference/preset-manifest.md) in the source package. For example, use `"presets": ["base"]` to include the base preset. After correcting the source, update the dependency in the consuming project and preview again.

## What if both Agents use AGENTS.md? {#shared-instructions}

Codex folds rules into `AGENTS.md`. Agy and OpenClaw may expect only the project instructions there. If you also installed and declared the Agy Adapter, try `npx jue apply --adapter codex --adapter antigravity --dry-run` with this example. When the conflict message names two targets and one path, keep the original. Alternating individual writes can remove rules needed by the other Agent.

For a shared handoff requirement, put it in the preset’s `AGENTS.md`, remove the separate `rules/evidence.md` in a copy of the example and preview both targets together again. Use separate workspaces when the rules must differ.

Check the source during direct conversion too. If Agy has a separate rule in `.agents/rules/evidence.md`, preview with `npx jue apply --from antigravity --adapter codex --dry-run`. When Codex needs to write that rule back into the `AGENTS.md` that Agy reads, Jue reports a conflict and keeps the entire batch unchanged. Agy would read that file on the next run even if it is absent today. To keep the rules separate, put them in a team preset and apply it to Codex in another project.
