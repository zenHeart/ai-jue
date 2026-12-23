# Antigravity native mapping

This reference is the maintained source for the Antigravity (`agy`) Adapter
mapping used by the internal preset. Verify the linked official pages before
changing a path or native field.

Verified on 2026-12-05

## Native roots

| Artifact | Components | Scope |
| --- | --- | --- |
| project | `<workspace>/.agents/` and `<workspace>/AGENTS.md` | project |
| user | `~/.gemini/config/` and `~/.gemini/AGENTS.md` | user |
| plugin | plugin root and `plugin.json` | project |

Antigravity discovers project components from `.agents/`. A plugin uses the
same component directories at its plugin root and declares its metadata in
`plugin.json` or `.antigravity-plugin/plugin.json`.

## Capability mapping

| Canonical capability | Project / user | Plugin | Native form |
| --- | --- | --- | --- |
| context | supported | n/a | managed `AGENTS.md` |
| rules | supported | supported | `rules/*.md` with `trigger` frontmatter |
| commands | degraded | degraded | generated as skill folders |
| skills | supported | supported | `skills/<name>/SKILL.md` |
| agents | supported | supported | `agents/<name>.md` |
| hooks | supported | supported | named groups in `hooks.json` |
| mcp | supported | supported | `mcp_config.json` with `mcpServers` |

Rule triggers are `always_on`, `model_decision`, `glob`, and `manual`. A
Canonical `alwaysApply` rule becomes `always_on`, and `globs` becomes the
comma-separated native `globs` field.

Canonical commands are rendered as skills because Antigravity exposes reusable
instructions through its skill surface. The Adapter reports this as
`commands: "degraded"`.

## Native validation

Run plugin validation in an isolated home so the user's account and settings
are not read or changed.

```bash
agy plugin validate --strict --json <plugin-directory>
```

Antigravity documents plugin validation. The project `.agents/` surface has no
documented headless validator, so project verification uses structural
round-trip tests and requires a human runtime smoke test for final adoption.

## Official sources

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
