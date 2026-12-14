# Daily Workflows

This page follows real user tasks. Users maintain one capability source; Jue
resolves, validates, and adapts it while Adapters absorb target-Agent differences.

## Start from an existing project

Extract existing assets, then adapt them to the target Agent:

```bash
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

`--dry-run` and `--check` are read-only. A real `apply` writes Artifacts
atomically and invokes the Adapter's native confirmation path.

## Manage capability assets

| Need | Location | Example |
| --- | --- | --- |
| Reusable team collection | Preset package | `jue-preset-team/skills/review/` |
| Project-owned asset | `.ai/` | `.ai/rules/release.md` |
| One external source | `capabilities` in `ai.config.js` | npm or GitHub Capability reference |
| Target-private setting | `tools.<target>` | `tools.hermes.cron` |

After adding a Skill, Rule, Command, Agent, Hook, or MCP server, preview the
affected targets:

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

When a Preset changes, commit its version and the consuming project's lock
together. The first external Capability resolution records `ai-jue.lock`; commit
that lock so other devices restore the same source.

## Apply one capability set to multiple Agents

```bash
npx jue apply --all --dry-run
npx jue apply --all
npx jue apply --all --check
```

A statically unsupported capability fails the whole run by default. After
reviewing the impact, skip explicitly:

```bash
npx jue apply --all --skip-unsupported
```

Skipped capability names and counts appear as structured warnings; all other
errors still fail.

## Promote to user scope

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

Config still resolves from the current project or the asset repository selected
by `--config`; Artifacts write to each Agent's native user paths. See
[User Scope and Cross-Project Reuse](./user-scope-and-reuse.md) for the support
matrix and boundaries.

## Use an external asset repository

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue apply --config /path/to/asset-repo --adapter codex
npx jue inspect --config /path/to/asset-repo --extension ai-jue-adapter-codex --diagnostics
```

`--config` accepts a config file or directory. Presets, `.ai/`, Capabilities, and
the lock resolve from the configuration root; Artifacts still write to the
current project or user root.

## Restore on another device

For bound devices, run `jue apply --sync`. To restore a full asset checkout, use the following steps.

Track `ai.config.js`, `.ai/`, Preset sources, `package.json`, the package lock,
and `ai-jue.lock` when present. Do not synchronize credentials, sessions, caches,
or `node_modules/`.

```bash
npm ci
npx jue apply --adapter claude --scope user --dry-run --frozen
npx jue apply --adapter claude --scope user --frozen
npx jue apply --adapter claude --scope user --check --frozen
```

If `--frozen` fails, stop; never update the lock automatically. See
[Cross-Device Sync](./cross-device-sync.md) for the complete flow.

## Diagnose and repair

```bash
npx jue inspect --diagnostics
npx jue inspect --extension ai-jue-adapter-claude --diagnostics
```

| Symptom | Action |
| --- | --- |
| No target selected | Pass `--adapter`, or declare `extensions` and `targets` |
| Adapter missing | Install the matching `ai-jue-adapter-*` package and retry the read-only command |
| check reports drift or conflict | Inspect paths and ownership, then decide whether to keep manual edits or re-apply |
| Static capability unsupported | Read the target support profile; use `--skip-unsupported` only after confirmation |
| `--frozen` fails | Check `ai-jue.lock` and dependency versions; do not update silently |
| Result is `unconfirmed` | Check the target-native confirmation path before accepting the result |

## Complete loop

```text
Edit Preset / .ai / ai.config
          ↓
jue apply --dry-run       Review the diff
          ↓
jue apply --check         Check drift and authorization
          ↓
jue apply                 Write atomically
          ↓
jue inspect --diagnostics Read diagnostic evidence
```

Done means the preview was reviewed, `check` exits 0, and the target Agent can
actually discover the generated capability.
