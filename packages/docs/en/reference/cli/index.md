# CLI Reference

Start with [asset discovery](../../guide/discover-assets.md). Use `--from` for direct conversion and project configuration for preset composition.

## Core commands

| Command | Purpose | Default side effect |
| --- | --- | --- |
| [`jue init`](workflow.md#jue-init) | Create minimal project config | Write config |
| [`jue apply`](workflow.md#jue-apply) | Diff and produce Artifacts | Write changes |
| [`jue inspect`](workflow.md#jue-inspect) | Check skill links, adapter readiness or sync status | Read only |

`apply` performs validation, comparison, and writing:

- preview: `jue apply --dry-run`
- CI: `jue apply --check`
- user installation: `jue apply --adapter claude --scope user`
- diagnostics: `jue inspect --diagnostics`

When moving a preview into CI, you can keep `--dry-run` and add `--check`. For example, `jue apply --adapter codex --dry-run --check` lists pending files, exits with `3` on drift and leaves the files untouched.

In scripts, omit unused options. Each explicit `--config`, `--scope` or `--artifact` takes one nonempty value. To apply to several targets, repeat the option, for example `--adapter codex --adapter claude`.

## Author tools

[Capability](capability.md) · [Preset](preset.md) · [Extension](extension.md)

## Global options

| Option | Meaning |
| --- | --- |
| `--lang` (alias `-l`) | Runtime language override (e.g. en, zh) |
| `--verbose` (alias `-v`) | Log Adapter decisions and detailed output |

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success, or `--check` found no required change |
| `1` | Empty whole-project `--from` source, config validation failure, internal error, or apply rollback |
| `2` | Unsupported Artifact kind or scope |
| `3` | Pending changes, drift, ownership, or write conflict |
| `4` | Required action not approved |

See [implementation status](../../developer/implementation-status.md) for gaps
between this target contract and current code.
