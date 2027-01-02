# Plugins and adapters

Adapters read native files and turn [presets](./presets.md) into project files, plugins or bundles. [Compare one rule and command](../guide/local-preset-development.md) across targets. Check the target, scope and format before reviewing conversion warnings.

[Grok Build](../agents/grok.md) and Codex read skills and attachments from the same `.agents/skills` directory. Install once for both clients.

## Choose a target

The middle column lists npm packages used by Jue. The last column shows what each adapter generates for distribution. Follow the Agent links for installation and verification details.

| Target | Adapter | Distribution format |
| --- | --- | --- |
| [Claude Code](../agents/claude-code.md) | `ai-jue-adapter-claude` | `plugin` · `.claude-plugin/plugin.json` |
| [Codex](../agents/codex.md) | `ai-jue-adapter-codex` | `plugin` · `.codex-plugin/plugin.json` |
| [Grok Build](../agents/grok.md) | `ai-jue-adapter-grok` | `project` · `.agents/skills` (skills and attachments only; native consumption unverified) |
| [Antigravity / Agy](../agents/antigravity.md) | `ai-jue-adapter-antigravity` | `plugin` · `plugin.json` |
| [Hermes](../agents/hermes.md) | `ai-jue-adapter-hermes` | `skill-plugin` · `plugin.yaml` |
| [OpenClaw](../agents/openclaw.md) | `ai-jue-adapter-openclaw` | `compatible-bundle` |
| [WorkBuddy](../guide/migration.md#workbuddy) | `ai-jue-adapter-workbuddy` | `.workbuddy/` · `.codebuddy/` · MCP |

## Preview a Codex plugin

In a [project configured for Codex](../guide/migration.md), check the manifest, skills and attachments before removing `--dry-run` to write the files.

```bash
npx jue apply --adapter codex --artifact plugin --dry-run
```

After installation in the target Agent, start a new session and ask the skill to read a known attachment. To support another Agent, see [adapter development](../developer/extensions.md).

## VS Code extension

With the [ai-jue extension](https://github.com/zenHeart/ai-jue/tree/main/packages/vscode-extension) installed, choose **ai-jue: Manage Personal Skill Sync** in the command palette, connect your private repository and select an Agent. Click **AI-Jue** in the status bar to [receive updates](../guide/cross-device-sync.md).
