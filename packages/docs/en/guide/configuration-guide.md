# Choose a source and override project fields

Use standard skills directly. Add `jue.config.js` to [compose presets](./presets.md). npm package `jue-preset-base` can be selected as `"base"`.

Jue expands nested dependencies before each preset, then processes `presets` in order, explicit `capabilities`, original project assets in `.agents/`, user text in the root `AGENTS.md` and inline fields in `jue.config.js`. Objects merge by key, later arrays and scalars win, and global instructions append. An inline body keeps inherited attachments. Different independent copies with the same ID require a source decision.

To sync only skills, omit `hooks`, `rules`, `commands` and `agents` and check that your presets also supply only skills. Jue skips empty source directories. Explicit sections synchronize the corresponding Claude Code Markdown files as a set and replace the corresponding Hooks settings in Claude Code and Codex. Even `{}` can clear existing entries. Review deletions and updates with `--dry-run` first.

## Separate source and destination

Run these in the destination project. Replace `../project` with the source project containing installed dependencies. Jue resolves configuration, presets and `.agents/` there and writes Claude Code files here.

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```

## Run project commands in VS Code

Open the command palette in a trusted local project. The repository’s VS Code extension uses the project installation of `ai-jue` when available and its bundled version for an empty project. Make sure VS Code can find Node.js on `PATH`.

For a Git project, open the repository root. In a multi-root workspace, choose a folder each time you run one of the commands below. Select the same folder for the check and the apply. Cancelling the picker stops the operation. Personal skill sync uses the device binding independently of this choice.

1. Run **ai-jue: Initialize**, choose a preset and installation option in the task terminal, then review the generated `jue.config.js`.
2. Run **ai-jue: Check Updates** (`apply --check`). Exit code 3 means changes are pending. Review the paths in the terminal. If the plan removes commands or changes hooks you want to keep, revise the configuration before continuing.
3. Run **ai-jue: Apply Configuration**. Run **Check Updates** again and expect exit code 0.

### Try one skill in an empty project

Create an empty `jue.config.js` and select the `jue-config` template with **Insert Snippet**. Try this in a separate empty project if you already have a configuration. Choose either this example or **Initialize** to start.

1. Keep `module.exports =` for CommonJS or select `export default` if `package.json` declares `"type": "module"`. Press Tab to choose `codex` or `claude`, then save the file.
2. Run **Check Updates** and expect exit code 3. Confirm that only the sample skill is pending, then run **Apply Configuration**. Look for `.agents/skills/jue-sample/SKILL.md` in Codex or `.claude/skills/jue-sample/SKILL.md` in Claude Code.
3. Change `jue-sample-v1` to `jue-sample-v2` in the configuration. Check for drift, apply and check again. Expect exit code 0. In a new session, invoke `jue-sample` and verify the returned marker separately from the file check.

### Give the skill access to a team handbook

To share a handbook connection, choose `claude` in the empty project above. Insert the `ai-mcp` snippet **on the line above** `skills:` so that `mcp` and `skills` are siblings. If you already have an `mcp` section, check for duplicate names and add only the missing server.

1. Run **Check Updates** and look for `.mcp.json`. Apply, open the file and check the name and URL under `mcpServers`. Edit the URL in `jue.config.js` and check again. Only the handbook configuration should change.
2. The `.invalid` URL is for checking files. Before starting the client, replace it with an approved endpoint and apply again, or remove the sample from both source and output. Keep credentials local. Verify connectivity separately by looking up a known entry in a fresh session.
3. To share instructions, rules, commands, skills, subagents, hooks and MCP together, [create a team preset](./creating-a-preset.md) and [compare both outputs](./local-preset-development.md). Codex reports project MCP as `degraded` and leaves the project configuration in place. Exit code 0 only confirms that files match the write plan. For MCP delivery, review [Codex user and plugin paths](../agents/codex.md) first.
