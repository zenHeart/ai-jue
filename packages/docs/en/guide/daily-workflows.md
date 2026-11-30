# Daily Workflows

This page follows the work users repeat after the first `jue init`. The same
Canonical DSL drives every target. A **Capability** is one reusable ability,
a **Preset** composes Capabilities, an **Adapter** translates them for an
Agent, and an **Artifact** is the target output. An **Extension** packages
executable Adapters and registry entries. The Canonical DSL is the shared
semantic layer between these six concepts.

## Start a project once

Install Jue, the Preset packages you use, and the Extensions for the target
Agents. The package manager remains the source of dependency versions.

```bash
npm install -D ai-jue jue-preset-base \
  ai-jue-adapter-claude ai-jue-adapter-codex ai-jue-adapter-openclaw
npx jue init
```

Keep the generated `ai.config.js` at the project root. A small multi-Agent
configuration looks like this:

```js
export default {
  presets: ["base", "team"],
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
    "ai-jue-adapter-openclaw",
  ],
  targets: {
    "claude-code": { artifact: "project" },
    codex: { artifact: "project" },
    openclaw: { artifact: "workspace" },
  },
};
```

`extensions` is the explicit trust boundary for executable packages. `targets`
selects the Agent and Artifact strategy. Presets and the local `.ai/` directory
hold portable Capability content. Put values that only a target understands
under `tools.<target>`. For example, Hermes scheduled jobs belong under
`tools.hermes.cron`, and OpenClaw bundle providers belong under
`tools.openclaw.bundleAdapter`.

## Maintain Capability assets

Use one owner for each asset so a later apply remains predictable.

| Need | Where to place it | Typical example |
| --- | --- | --- |
| A reusable team collection | Preset package | `jue-preset-team/skills/review/` |
| A project-only asset | `.ai/` | `.ai/rules/release.md` |
| One external source | `capabilities` in `ai.config.js` | An npm or GitHub Capability reference |
| A target-only setting | `tools.<target>` | `tools.hermes.cron` |
| An Extension-owned type | A namespaced Canonical Capability | `extensions.vendor.audit` |

Add a new Skill, Rule, Command, Agent, Hook, or MCP server to its owning
Preset or `.ai/` directory, then preview the affected targets.

```bash
npx jue apply --adapter claude-code --adapter codex --dry-run
```

When a Preset changes, commit the Preset version and the consuming project's
package lock together. When an external Capability is resolved, Jue records
its source identity in `ai-jue.lock`. Commit that lock with the project so
other devices resolve the same source. Use `--frozen` in CI when the lock must
remain unchanged.

## Apply one Capability set to several Agents

The Canonical DSL is resolved once for an invocation. Each selected Adapter
then maps that result to its Agent-native Artifact.

```bash
# Preview all configured targets
npx jue apply --all --dry-run

# Apply selected targets explicitly
npx jue apply \
  --adapter claude-code \
  --adapter codex \
  --adapter openclaw
```

An Extension may register more than one Adapter. Select a specific Adapter
with `package#adapterId` when the package contains multiple identities.

```bash
npx jue apply --adapter vendor-extension#review-agent --dry-run
npx jue inspect \
  --extension vendor-extension \
  --adapter vendor-extension#review-agent \
  --diagnostics
```

Choose a non-default Artifact with `--artifact` or
`targets.<adapter>.artifact`. The Adapter declares valid Artifact kinds,
aliases, supported Capabilities, and confirmation paths. Jue uses that
metadata instead of a target table in the project configuration.

## Preview, check, and diagnose

Use the three modes for three different decisions.

```bash
# Review the proposed Artifact changes. No files are written.
npx jue apply --adapter codex --dry-run

# Run the same resolution and drift checks in CI. No files are written.
npx jue apply --adapter codex --check

# Inspect link patterns and Extension readiness. This is read-only.
npx jue inspect --diagnostics
npx jue inspect --extension ai-jue-adapter-codex --diagnostics
```

`--dry-run` is the review point before a write. `--check` is the repeatable CI
gate for configuration, drift, authorization, and target confirmation.
`inspect --diagnostics` explains broken or degraded project links. Adding
`--extension` also reports package resolution, Adapter Capability support, and
apply readiness. Review `portable`, `transformed`, `degraded`, `unsupported`,
and `blocked` results before applying.

## Move the same setup to another device

Track the project inputs that define the Capability set and its executable
dependencies:

1. Commit `ai.config.js`, the `.ai/` assets, Preset source or version
   references, `package.json`, the package-manager lock file, and
   `ai-jue.lock` when it exists.
2. Keep credentials, Agent sessions, runtime databases, caches, and user-home
   state in the target Agent's private environment. Use environment references
   for MCP credentials.
3. On the new device, clone the project and install dependencies with the same
   package manager.

```bash
npm ci
npx jue inspect --diagnostics
npx jue apply --all --frozen --dry-run
npx jue apply --all --frozen
```

The first real apply may populate a missing Capability cache and refresh the
lock. After the lock is committed, `--frozen` makes source and Extension
identity drift visible before any Artifact write. A local `file:` Preset must
also be available at the same repository path or be changed to a published
version before the new device can resolve it.

## Migrate an existing Agent setup

Migration uses the same conversion path as a normal apply.

```text
Agent-native files → Adapter → Canonical DSL → Adapter → target Artifact
```

Start by adding the target Extension and a minimal `ai.config.js`. Run a dry
run for the existing target, inspect its support profile, and review every
mapping before writing. Portable assets move into `.ai/` or a Preset. Values
that only the original Agent understands stay in that target's `tools.<target>`
configuration and remain attached to the original target.

For an existing OpenClaw project, the normalizer reads the legacy
`tools.<target>.bundleFormat` selector and creates an explicit provider for
the Adapter. Update the project to the current form after the preview:

```js
export default {
  tools: {
    openclaw: {
      bundleAdapter: "ai-jue-adapter-codex",
    },
  },
};
```

Hermes scheduled jobs follow the target-private shape shown in the
[Hermes profile](../agents/hermes.md). They stay in `tools.hermes.cron` while
Skills and MCP continue through the Canonical DSL.

## Troubleshoot a blocked workflow

| Symptom | Check first | Next action |
| --- | --- | --- |
| No target is selected | `targets`, `extensions`, and the Adapter package name | Add the trusted Extension or pass an explicit `--adapter` |
| An Extension cannot load | `jue inspect --extension <package> --diagnostics` | Install the package, check its `exports`, and verify its Core peer range |
| A namespaced Capability is unknown | Extension registration and the Capability namespace | Install the owning Extension and add it to `extensions` |
| `--frozen` reports a lock mismatch | `ai-jue.lock` and the package lock | Resolve once with the intended versions, review the diff, then commit the lock |
| A result is `degraded` or `unsupported` | The target's support profile | Keep the source Capability portable or configure its target-private mapping |
| `--check` reports drift | The managed Artifact paths and recent manual edits | Review the dry-run diff and apply from the canonical project state |
| Confirmation is `unconfirmed` | The target's native CLI or parser | Install the target validator or perform the documented native read-back |
| An OpenClaw bundle provider is invalid | `tools.openclaw.bundleAdapter` and its package export | Use a trusted Extension that declares the requested Artifact strategy |
| Hermes cron validation fails | `tools.hermes.cron` job IDs and object values | Use path-safe IDs and complete job objects, then preview again |

For target-specific mappings, use the [Agent support profiles](../agents/).
For the complete field contract, use the [Project Configuration
Reference](../reference/project-config.md). For Extension authoring, see
[Extending Jue](extensions.md).
