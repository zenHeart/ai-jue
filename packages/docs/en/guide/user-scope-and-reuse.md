# User Scope and Cross-Project Reuse

Write the same Canonical assets into each Agent's native user directory to reuse
them across projects. This page explains the source, targets, scope, and
verification.

## 1. Confirm source and targets

The source can be the current project or an external asset repository:

```bash
npx jue apply --config /path/to/asset-repo --all --scope user --dry-run
```

`--config` accepts a config file or directory. Presets, `.ai/`, Capabilities,
and the lock resolve from that root; Artifacts write to the selected Agent's user
root.

For one target, name the Adapter explicitly:

```bash
npx jue apply --adapter claude --adapter codex --scope user --dry-run
```

`--scope user` overrides `targets.<adapter>.scope`; the default remains
`project`. User scope requires an explicit `--adapter`, `--all`, or `targets`
selection. Project footprints are not user-home authorization.

## 2. Support matrix

| Adapter | User-scope capabilities |
| --- | --- |
| Claude Code | Declared capabilities including context, Skills, and MCP |
| Codex | context, Skills, MCP |
| Cursor | Skills, MCP |
| OpenClaw | context, Skills, and hooks in the default user workspace |
| Hermes | memories, Skills, MCP, cron |

Each Adapter declares only its implemented subset. See the
[Agent support profiles](../agents/) for paths and limits. Plugin,
compatible-bundle, and skill-plugin cannot be combined with user scope.

## 3. Preview and apply

Show what each target will create, update, preserve, and skip:

```bash
npx jue apply --all --scope user --dry-run
```

After confirmation, apply:

```bash
npx jue apply --all --scope user
```

If a target statically declares a capability unsupported, the default is
failure. Add `--skip-unsupported` only when needed, and explain the skipped
capability names and counts.

## 4. Verify

```bash
npx jue apply --all --scope user --check
npx jue inspect --diagnostics
```

If `--check` is nonzero, stop and explain pending changes, drift, unauthorized
actions, or unsupported capabilities. Finally, ask each target Agent to read one
generated Skill or rule and confirm it can discover it.

## Difference from cross-device restore

- This page writes assets into the current device's user directories; it does not
  perform Git synchronization.
- See [Cross-Device Sync](./cross-device-sync.md) for sources, locks, and restore.
