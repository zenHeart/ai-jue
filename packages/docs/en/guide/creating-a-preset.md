# Share a handoff process across Claude Code and Codex

Every handoff needs verification results. Some teammates use a command in Claude Code, others invoke a skill in Codex. Put the rule, the entry point and the review procedure in one team preset. Each project selects adapters to generate native files. Change the rule in one place.

For an existing project, [preview what you can capture](./discover-assets.md). To try this from scratch, create `team/` beside an empty project. Save these files relative to that directory.

## 1. Define the handoff and assign roles

Project instructions say when to hand off, the rule specifies the evidence and the command starts the handoff. A skill carries the checklist and a subagent reviews the evidence independently. Replace `team marker` with a sanitized check of your own.

**`package.json`**

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "private": true,
  "files": ["AGENTS.md", "rules", "commands", "skills", "agents", "hooks", "mcp.json"]
}
```

**`AGENTS.md`**

```md
Use the team checklist before handing off a change.
```

**`rules/evidence.md`**

```md
Include the check command and result in every handoff.
```

**`commands/handoff.md`**

```md
Summarize the change using the team checklist.
```

**`skills/review/SKILL.md`**

```md
---
name: review
description: Review a handoff against the team checklist.
---
Read references/team.md and report missing checks.
```

**`skills/review/references/team.md`**

```md
team marker
```

**`agents/verifier.md`**

```md
---
name: verifier
description: Check handoff evidence.
---
Report missing results without modifying files.
```

## 2. Optionally add an automatic check and a tool connection

A hook runs a command on an event. This one prints the Node version at session start. The MCP configuration describes a handbook service with a placeholder `.invalid` address. **Test generation in an empty project only.** Review the command and remove the placeholder service or use an approved endpoint before starting an Agent. Keep credentials local. You can skip both files for the first exercise.

**`hooks/SessionStart/index.json`**

```json
[{"script":"node --version"}]
```

**`mcp.json`**

```json
{"servers":{"handbook":{"type":"http","url":"https://handbook.example.invalid/mcp","scope":"project"}}}
```

For an existing Claude Code project, [preview capture](./discover-assets.md) to convert `.mcp.json` and its `mcpServers` field. In a preset or `.agents/mcp.json`, put the service names under `servers`. In `jue.config.js`, use `mcp.servers`. Check the source if the preview reports the wrong field.

**Only need the handbook?** In a separate empty project beside `team/`, install `ai-jue` and `ai-jue-adapter-claude`. Save the following as `jue.config.js`. The name `handbook` selects one server from the file above.

```js
module.exports = {
  extensions: ["ai-jue-adapter-claude"],
  capabilities: { handbook: { type: "mcp", source: "file:../team" } }
}
```

Run `npx jue apply --adapter claude --dry-run`. Expect only `.mcp.json`. Stop at preview for the placeholder URL. If you need the full handoff workflow, continue with the team package below.

## 3. Check what teammates receive

Run `npm pack --dry-run --ignore-scripts` in `team/`. Check the selected files and attachments and exclude personal paths, sessions and credentials. Use `private: true` for local sharing.

**Preferred first check** — [preview both targets in an empty project](./local-preset-development.md) and review conversion warnings. See the [preset manifest](../reference/preset-manifest.md) to compose packages or reference individual capabilities. See [extension development](../developer/extensions.md) to add a capability type or Agent.
