# Core Workflow

## `jue init`

`jue init` takes no options. It prompts interactively: whether to create a config file, which preset to use (default `base`), whether to install the preset package via npm/pnpm/yarn, and whether to create the `.ai/` directory structure. It then writes a minimal `ai.config.js` (`ai.config.cjs` in ESM projects).

If a config already exists, `init` skips creation and prints a warning; it never silently overwrites.

```bash
jue init
```

## `jue apply`

```bash
jue apply [--watch] [--adapter <name>...] [--all] [--frozen] \
          [--dry-run | --check] [--scope <project|user>] \
          [--artifact <kind> | --artifact-kind <kind>]
```

| Option | Description |
| --- | --- |
| `--watch`, `-w` | Re-run apply whenever the config or `.ai/` files change |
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

## `jue inspect`

```bash
jue inspect [--extension <id>] [--adapter <id>] [--diagnostics]
```

`--diagnostics` scans `.claude/skills`, `.cursor/skills`, `.codex/skills`, and `.agents/skills` in the current project and reports broken, degraded, in-repo, and out-of-repo Skill link patterns (RFC-0004). `--extension <id>` selects the Extension package to inspect. When both flags are set, link findings print first, then Extension diagnostics. With neither option, inspect prints a warning and ends.

Together, `--extension` and `--diagnostics` also report the Extension's npm resolution issues, the capability-support levels of its declared Adapters, and the current project's apply readiness (pending changes, drift conflicts, unauthorized changes). Readiness uses the same scope, Artifact root, and Artifact kind as apply. The command exits 0 after printing link findings. It never writes configuration, cache entries, locks, or Artifacts.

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
