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

## Why does the old name still appear? {#retained-skills}

After renaming the preset skill `review` to `review-change` or removing it, run the full preview in the consuming project.

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

Apply and verify the replacement first. Check `.claude/skills/review` and `.agents/skills/review` separately. A successful check can still report retained copies. Keep shared directories in place until you have checked every consumer, including Codex, Agy and Grok Build.

To move one verified, unchanged copy created with 3.2.4 or later, choose a dedicated directory such as Claude Code’s. Keep at least one skill in the full source. Preview the exact file list, scope, provider and local backup location. Confirm only after checking that no other tool uses this directory.

```bash
npx jue apply --adapter claude --scope project --retire-skill review --dry-run
npx jue apply --adapter claude --scope project --retire-skill review --confirm-plan <digest>
npx jue apply --adapter claude --scope project --restore-skill review --dry-run
npx jue apply --adapter claude --scope project --restore-skill review --confirm-plan <restore-digest>
```

Replace each placeholder including angle brackets with the digest from its own preview. Run the last two commands only to undo the move. For a personal copy, use `--scope user` throughout. Keep the same source options. Restart the Agent and verify the old name disappears or returns. For older records or a blocked move, keep both copies and compare in a separate workspace. [Review checks and recovery](../reference/cli/workflow.md#copy-ownership).

### Remove one old command or MCP service {#retained-outputs}

After renaming a command or MCP service in the preset, apply the full source and verify the replacement first. Keep the same configuration, Adapter and scope. In the preview, find the old relative path or service name and copy its output ID. Check for other readers before continuing.

```bash
npx jue apply --adapter claude --scope project --dry-run
npx jue apply --adapter claude --scope project --retire-output <id> --dry-run
npx jue apply --adapter claude --scope project --retire-output <id> --confirm-plan <digest> --check
npx jue apply --adapter claude --scope project --retire-output <id> --confirm-plan <digest>
```

Replace the placeholders including angle brackets. A confirmed check returns `3` while pending and `0` after execution. Restart Claude Code and check its command list or MCP settings. For example, removing `team.v1` in `.mcp.json` keeps `team.v2` and unrelated settings. Review executable definitions before restoring. To undo, leave the entry absent from the source and request a fresh confirmation.

```bash
npx jue apply --adapter claude --scope project --restore-output <id> --dry-run
npx jue apply --adapter claude --scope project --restore-output <id> --confirm-plan <restore-digest>
```

For personal outputs use `--scope user` throughout. See [eligibility, backups and conflicts](../reference/cli/workflow.md#output-moves).

### How do I update a skill used by two Agents?

Codex and Antigravity can read the same project copy in `.agents/skills/`. Install both Adapters and use the original project source. Preview together, apply together, then check both.

```bash
npx jue apply --adapter codex --adapter agy --dry-run
npx jue apply --adapter codex --adapter agy
npx jue apply --adapter codex --adapter agy --check
```

Apply once with both targets to register them, even if the copy is current. Include both on subsequent edits. A full preview reports retained copies. Check external readers such as Grok Build before moving anything. Shared copies stay in place. [Review JSON and file ownership](../reference/cli/workflow.md#copy-ownership).

### Keep Codex after Agy stops using one shared skill {#detach}

First confirm Agy and any external readers have stopped using that copy. Keep the original preset unchanged. If you already edited it, preview the last applied version in the same project first. On upgrade, apply that version once with both original Adapters to record the writers. Preview with the **remaining** Adapter. Match the path and copy the ID next to `antigravity`.

```bash
npx jue apply --adapter codex --scope project --dry-run
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --dry-run
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --confirm-plan <digest> --check
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --confirm-plan <digest>
```

Replace `<digest>` with the second preview's value. Check returns `3` before confirmation and `0` afterward. Only the local registration changes. Files remain discoverable. Now edit the preset and apply with Codex alone. To rejoin, apply the current source with both targets and check again. For one shared MCP service, keep `--adapter claude`, select `--detach-consumer workbuddy` and match the complete service name in `.mcp.json`. [Limits and recovery](../reference/cli/workflow.md#detach).

## How can teammates reuse a preset from a private repository? {#private-preset}

Give npm the repository location and Jue the package name. Here the team repository contains `jue-preset-team` at its root. Start with the CLI and Adapters installed in the consuming project. Confirm that the workstation or CI already has read access, then merge this dependency into its `package.json`. Substitute the organization, repository and full commit SHA. Keep credentials in the local or CI environment.

Use the protocol already authorized on the consuming machine. For `git+ssh`, first verify that its SSH key has read access to this repository.

```json
{
  "devDependencies": {
    "jue-preset-team": "git+https://github.com/ORG/REPO.git#COMMIT_SHA"
  }
}
```

**Reuse the full preset.** Review the source and package contents. Run `npm install --ignore-scripts` and `npm ls jue-preset-team`. Keep `presets: ["team"]` from the example above and compare both previews with the table. Commit the dependency declaration and lockfile together. Refresh the lockfile when changing the commit.

**Reuse just the handbook connection.** Install the same package in a separate empty project and use this configuration. Match the version in the installed package’s `package.json`. Run `npx jue apply --adapter claude --dry-run` and expect only `.mcp.json`. After applying, check `mcpServers.handbook`. The example URL is for inspecting files only.

```js
module.exports = {
  extensions: ["ai-jue-adapter-claude"],
  capabilities: {
    handbook: { type: "mcp", source: "npm:jue-preset-team@1.0.0" }
  }
}
```

Check the direct dependency and version with `npm ls --depth=0 jue-preset-team`. Keep the digest in the npm lockfile here. Setting `integrity` on the reference selects archive resolution. A missing direct installation can also trigger an `npm pack` lookup in the configured registry. For a private package, resolve installation problems first or use [`file:`](./creating-a-preset.md) with an authorized local checkout.

**Rebuild in frozen CI.** If the Git dependency lacks `integrity` in the lockfile, run `npm pack --ignore-scripts` in the reviewed checkout. Keep the archive in an approved private location and make the same bytes available at the same relative path in CI. Replace the Git dependency with `npm install -D --ignore-scripts ./vendor/jue-preset-team-1.0.0.tgz`. Verify the lockfile digest, commit the configuration and dependency changes and follow [frozen rebuilds](../reference/cli/capability.md).

[npm Git dependency syntax](https://docs.npmjs.com/cli/v10/configuring-npm/package-json/#git-urls-as-dependencies) checked on 2026-12-22.

## What if both Agents use AGENTS.md? {#shared-instructions}

Codex folds rules into `AGENTS.md`. Agy and OpenClaw may expect only the project instructions there. If you also installed and declared the Agy Adapter, try `npx jue apply --adapter codex --adapter antigravity --dry-run` with this example. When the conflict message names two targets and one path, keep the original. Alternating individual writes can remove rules needed by the other Agent.

For a shared handoff requirement, put it in the preset’s `AGENTS.md`, remove the separate `rules/evidence.md` in a copy of the example and preview both targets together again. Use separate workspaces when the rules must differ.

Check the source during direct conversion too. If Agy has a separate rule in `.agents/rules/evidence.md`, preview with `npx jue apply --from antigravity --adapter codex --dry-run`. When Codex needs to write that rule back into the `AGENTS.md` that Agy reads, Jue reports a conflict and keeps the entire batch unchanged. Agy would read that file on the next run even if it is absent today. To keep the rules separate, put them in a team preset and apply it to Codex in another project.
