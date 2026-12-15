# Core Workflow

[Jue 2.7.0](../../guide/start-with-a-prompt.md) adds selective capture, installation and discovery. `init --from claude --skill NAME` reads project skills by default. Use `--scope user` for personal input and `--destination user` to write personal sources. `apply --base-skills --adapter codex --scope user` installs the starter skills from the installed base preset. `init --sync-tools git|github` prepares missing sync dependencies. Preview with `--dry-run`.

## `jue init`

`jue init` creates a minimal `ai.config.js` interactively and writes either
`export default` or `module.exports =` according to the project module format. It
asks whether to create the config, which preset to use (default `base`), whether
to install that preset, and whether to create `.ai/`.

`--from <adapter>` extracts existing Agent assets into `.ai/`; `--dry-run` previews
writes, `--yes` accepts noninteractive defaults, and `--adapter` selects the target
Adapters written into the config. If a config already exists, `init` prints a
warning and never silently overwrites it.

```bash
jue init
jue init --from claude --dry-run --yes
jue init --from cursor --adapter codex --dry-run
```

Project previews report counts and conflicts. For Claude Code and Codex, `jue init --from claude --scope user --dry-run` lists user skill names. Add `--skill review` to preview that skill’s files and conflicts.

## `jue apply`

`jue apply --skill NAME --adapter codex --dry-run` plans only the named skill and attachments. Repeat `--skill` for several. Select Claude Code or Codex explicitly. Project scope is the default. Compare and reconcile differing existing files before retrying.

`apply --from claude --adapter codex` converts source assets directly. Use `apply --adapter codex` to load presets and `.ai/`.

```bash
jue apply [--from <adapter>] [--config <path>] [--watch] \
          [--adapter <name>...] [--all] [--frozen] [--skip-unsupported] \
          [--dry-run | --check] [--scope <project|user>] \
          [--artifact <kind> | --artifact-kind <kind>]
```

| Option | Description |
| --- | --- |
| `--from <adapter>` | Extract existing Agent assets into Canonical content and apply them without a pre-existing config |
| `--config <path>` | Load config from a file or asset-repository directory; Artifacts still write to the current project or user root |
| `--watch`, `-w` | Re-run apply whenever the config or `.ai/` files change |
| `--skip-unsupported` | Remove non-empty Capabilities declared unsupported by the current target and continue; the default is failure |
| `--adapter <name>...` | Target specific Adapters; repeatable. Accepts package names, Adapter metadata aliases, and `package#adapterId` for multi-Adapter Extensions |
| `--all`, `-a` | Apply to every available target in the config |
| `--frozen` | Require immutable Capability Source references and validate Extension-owned Capability lock identities |
| `--dry-run` | Preview changes without writing; unsupported capabilities exit 2 |
| `--check` | Check configuration, drift, authorization, and target confirmation without writing |
| `--scope <project\|user>` | Select the Artifact installation boundary; overrides `targets.<adapter>.scope`, default `project` |
| `--artifact <kind>`, `--artifact-kind <kind>` | Artifact kind: `project`, `workspace`, `plugin`, `compatible-bundle`, `skill-plugin`, depending on what the adapter supports |

One invocation reads and validates the config, converts it to the Canonical DSL, resolves the plugin manifest, computes changes through the adapter's `write()`, then handles the chosen mode. A failure in any stage must not report success.

| Mode | Writes | Purpose |
| --- | --- | --- |
| default | Yes | Apply changes atomically |
| `--dry-run` | No | Preview Artifact changes; always exits 0 |
| `--check` | No | CI check for config, drift, and authorization; when converged, run read-only confirmation, warn when unavailable, and exit non-zero when confirmation fails |

`--dry-run` and `--check` require the config and Adapter to exist. They do not
initialize config, install packages, update `ai-jue.lock`, or populate the
durable Capability cache. Exact pinned remote Capabilities may use an existing
cache entry; uncached remote Capabilities fail with guidance to run a real
apply first. They write neither the config root nor the Artifact root. Adapter
discovery reads package names without executing entrypoints. Only packages
selected by `extensions`, enabled `targets`, explicit `--adapter`, or `--all`
enter the trusted catalog. Installed Adapter footprints come from
`metadata.discovery`; the missing-official-package installation snapshot is
generated from built-in metadata and checked for parity. Before invoking each
writer Jue prints one resolved-target line:

```text
adapter=<id> scope=<project|user> root=<absolute path> artifact=<kind>
```

After an atomic write, apply invokes the Adapter's target-native confirmation.
`confirmed` reports success; `unconfirmed` explicitly reports that no native
confirmation path exists without rolling back the write; `failed` exits 1.
The same status semantics apply to a converged `--check`: `unconfirmed` does
not change the filesystem-convergence exit code, while `failed` exits 1.
`apply` requires no interactive authorization; use `--dry-run` and `--check` for
previews and CI validation. User scope still resolves configuration from the
current project, but writes Artifacts to each target Agent's native user path.
User scope requires an explicit `--adapter`, `--all`, or `targets` selection;
project footprints are not user-home authorization. The misspelled `--adpater`
is still accepted and prints a warning.

Exit codes: no change or applied 0, pending or blocked by drift 3, unauthorized
4, rolled back or native confirmation failed 1. A missing, invalid, or
Host-incompatible Adapter Core peer range, an unsupported scope, a non-empty
Canonical capability declared `unsupported` by the Adapter, or a user-scope
Plugin-class Artifact combination exits 2 before Adapter writes.
Explicit `--skip-unsupported` or `targets.<adapter>.onUnsupported: "skip"` skips
only static unsupported Capabilities; all other errors still fail.

## `jue inspect`

`jue inspect --assets [--adapter codex] [--sessions]` returns a read-only local inventory with optional Agent selection and session analysis. See [discovery](../../guide/discover-assets.md).

```bash
jue inspect [--extension <id>] [--adapter <id>] [--config <path>] [--diagnostics]
```

`--diagnostics` scans `.claude/skills`, `.cursor/skills`, `.codex/skills`, and `.agents/skills` in the current project and reports broken, degraded, in-repo, and out-of-repo Skill link patterns (RFC-0004). `--extension <id>` selects the Extension package to inspect. When both flags are set, link findings print first, then Extension diagnostics. With neither option, inspect prints a warning and ends.

Together, `--extension` and `--diagnostics` also report the Extension's npm resolution issues, the capability-support levels of its declared Adapters, and the current project's apply readiness (pending changes, drift conflicts, unauthorized changes). Readiness uses the same scope, Artifact root, and Artifact kind as apply. The command exits 0 after printing link findings. It never writes configuration, cache entries, locks, or Artifacts.

`--config <path>` makes readiness checks load config, Presets, Capabilities, and
the lock from an external asset repository while Skill-link scanning still uses
the current project.

When an Extension package contains multiple Adapters, `jue apply` selects one
with `package#adapterId`. `jue inspect --extension <package> --adapter <adapterId>
--diagnostics` uses the same identity for readiness diagnostics.

## JSON output

There is no unified `--json` option. The only command with `--json` is
`jue check` (checks installed preset versions), which prints a preset-list JSON
to stdout. Private, workspace, `file:`, and `link:` Presets report
`skipped: true` and do not query the registry:

```json
{
  "presets": [
    {
      "preset": "base",
      "packageName": "jue-preset-base",
      "installedVersion": "1.0.0",
      "latestVersion": "1.1.0",
      "hasUpdate": true
    }
  ]
}
```

Each entry carries `preset`, `packageName`, `installedVersion` (`"unknown"` when it cannot be resolved), `latestVersion`, and `hasUpdate`. Entries whose npm lookup failed carry no version fields, only `preset`, `packageName`, and `error`.

## Personal skill sync

Bind the device with `init --sync-repo`, receive with `apply --sync`, and inspect local status with `inspect --sync --diagnostics`. See [cross-device sync](../../guide/cross-device-sync.md) for publishing, conflicts and recovery.
