# ai-jue-adapter-antigravity

Google Antigravity (`agy`) Adapter for the Canonical DSL.

## Install

```bash
npm install -D ai-jue-adapter-antigravity
```

## Native surface

| Artifact | Root | Capabilities |
| --- | --- | --- |
| project | `.agents/` plus `AGENTS.md` | Rules, Skills, Agents, Hooks, MCP, context |
| user | `~/.gemini/config/` plus `AGENTS.md` | Rules, Skills, Agents, Hooks, MCP, context |
| plugin | plugin root plus `plugin.json` | Rules, Skills, Agents, Hooks, MCP |

Canonical commands are emitted as named Skills and are reported as degraded.
Plugin confirmation runs `agy plugin validate --strict --json` in an isolated
home. Project confirmation is `unconfirmed` until a human opens the workspace
and reads a generated asset.

The maintained mapping and official source links live in
[`jue-preset-internal`](../jue-preset-internal/skills/adapter-creator/references/antigravity-native-mapping.md).
