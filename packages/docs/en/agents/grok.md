# Grok Build

Jue uses one capability model for project context, rules, commands, skills, subagents, hooks, MCP and presets. Grok Build currently consumes the shared Agent Skills surface, including skill directories, bodies and attachments, so Read, Write and Artifact are Partial for that surface. Confirm is Unverified. Check your client using the steps below.

Grok Build reads Agent Skills from `.agents/skills/<name>/SKILL.md` in a project or in your home directory. Maintain a single copy for Grok Build and Codex. Keep referenced files next to the skill.

## Try it

Follow [the installation guide](../guide/agent-quickstarts.md), then ask a new Grok session to use the jue skill and list the skills in this project. Compare any duplicate names and attachments before choosing a source.

## Verify Grok's shared skill surface

Use `jue apply --adapter grok` to write the project's Grok shared skill surface. A preset can combine project context, rules, commands, skills, subagents, hooks and MCP. Preview each target Adapter before applying so you can inspect the native files it will generate. Run `jue inspect --assets --adapter grok` to inventory the project and your home directory. To install the bundled skill for your user, run `jue apply --base-skills --scope user --adapter grok`. To promote a project skill called `review`, run `jue apply --skill review --scope user --adapter grok`.

Check the loaded location locally with `grok inspect --json`. If your project copy is missing, [check project trust and the reported source](../guide/agent-quickstarts.md#which-copy). In a fresh session ask Grok to use the skill and quote a line from its attachment. Keep the raw inventory private. For a second device, follow [personal sync](../guide/cross-device-sync.md).
