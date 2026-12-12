# User Scope and Cross-Project Reuse

Write the same Canonical assets into each Agent's native user directory to reuse
them across projects. This page explains the source, targets, scope, and
verification.

## 1. Confirm source and targets

The source can be the current project or an external asset repository:

```bash
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --dry-run
```

`--config` accepts a config file or directory. Presets, `.ai/`, Capabilities,
and the lock resolve from that root; Artifacts write to the selected Agent's user
root.

For one target, name the Adapter explicitly:

```bash
npx jue apply --adapter claude --scope user --dry-run
```

`--scope user` overrides `targets.<adapter>.scope`; the default remains
`project`. User scope requires an explicit `--adapter`, `--all`, or `targets`
selection. Project footprints are not user-home authorization. Start with one
Adapter, confirm its paths and capability subset, then expand the selection.

## 2. Support matrix

| Adapter | User-scope capabilities |
| --- | --- |
| Claude Code | Declared capabilities including context, Skills, and MCP |
| Codex | context, Skills, MCP |
| Cursor layout (`cursor`) | Skills, MCP |
| OpenClaw | context, Skills, and hooks in the default user workspace |
| Hermes | memories, Skills, MCP, cron |
| Antigravity / Agy | `~/.gemini/config/` · Skills, Rules, Agents, Hooks, MCP |

Each Adapter declares only its implemented subset. See the
[Agent support profiles](../agents/) for paths and limits. Plugin,
compatible-bundle, and skill-plugin cannot be combined with user scope.

## 3. Preview and apply

Show what the target will create, update, preserve, and skip:

```bash
npx jue apply --adapter claude --scope user --dry-run
```

After confirmation, apply:

```bash
npx jue apply --adapter claude --scope user
```

If a target statically declares a capability unsupported, the default is
failure. Add `--skip-unsupported` only when needed, and explain the skipped
capability names and counts. This option filters only Canonical capabilities
marked `unsupported`. It does not bypass scope, Artifact-kind, extension-trust,
or native-confirmation errors.

The Codex, Cursor-layout, OpenClaw, and Hermes Adapters write only their declared user-scope subsets.
Preview each target before accepting a degraded or skipped capability:

```bash
npx jue apply --adapter codex --scope user --skip-unsupported --dry-run
npx jue apply --adapter cursor --scope user --skip-unsupported --dry-run
npx jue apply --adapter openclaw --scope user --skip-unsupported --dry-run
npx jue apply --adapter hermes --scope user --skip-unsupported --dry-run
```

## 4. Verify

```bash
npx jue apply --adapter claude --scope user --check
npx jue inspect --diagnostics
```

If `--check` is nonzero, stop and explain pending changes, drift, unauthorized
actions, or unsupported capabilities. Finally, ask each target Agent to read one
generated Skill or rule and confirm it can discover it.

OpenClaw user scope writes to `~/.openclaw/workspace/`. Hermes user scope writes
to `~/.hermes/`. Project scope writes the workspace Artifact under the current
project root. `init --from` currently reads source Artifacts from the project
root and does not scan `~/.claude/`, `~/.openclaw/`, or `~/.hermes/` directly.

## Difference from cross-device restore

- This page writes assets into the current device's user directories; it does not
  perform Git synchronization.
- See [Cross-Device Sync](./cross-device-sync.md) for sources, locks, and restore.
