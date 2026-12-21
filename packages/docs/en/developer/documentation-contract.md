# Documentation Source-of-Truth Contract

## Priority

Accepted RFC records decisions; Architecture defines the six concepts;
Specifications define testable Canonical DSL semantics; Reference defines CLI,
configuration, npm conventions, and API; Agent profiles record evidence;
Developer docs record gaps; Guides and README teach user tasks.

Architecture, Specifications, and Reference describe the target contract. Agent
profiles and Developer docs describe current facts. Conflicts are fixed rather
than guessed around.

## Human-authored root README

The root README explains the project's origins and the problems users face. Keep both languages aligned on the three meanings of Jue, fragmented configuration and experience, the goal of turning practice into team standards, and four tasks of implementing features, fixing defects, reviewing code and understanding a project. Give each task a usable prompt, an observable result and a way to reuse the method.

Refresh examples against the implementation. Update only the installation prompt block from the corresponding Guide. Ask maintainers to review changes to the mission or removal of scenarios. Package metadata tooling creates a starter README only when the file is missing.

## Closed concept set

Public terms are exactly Capability, Preset, Canonical DSL, Extension, Adapter,
and Artifact. Aliases for normalized structures, target-private containers,
converter types, output drivers, execution plans, lifecycles, validators, and
runtime stages remain fields, methods, Artifact properties, or ordinary
behavior descriptions.

## Ecosystem reuse

- npm `package.json` is the package source of truth.
- npm `peerDependencies` is the API compatibility source of truth.
- Node.js `exports` is the Extension entrypoint source of truth.
- `defineExtension()` is the sole Adapter inventory.
- The Extension default export is the runtime-contract source of truth; Adapter
  methods and capability metadata live only in the `defineExtension()` result.
- Agent-native Plugins, Bundles, configs, and discovery protocols are adapted as
  Artifacts instead of duplicated.

## Change gate

### Change-amplification gate

Core defines a new public capability value's baseline semantics in one place.
Only Adapters opting into that value change. If every Adapter needs the same
declaration, first move it to a host-owned default or prove that the declaration
actually varies by target. The CLI invokes validated Adapter objects and never
reconstructs the Extension contract from package-level exports.

Public changes update both languages, Architecture, Reference, Agent profiles,
Developer status, and contract tests. A new concept requires an RFC proving the
six concepts cannot express it. Planned behavior uses a `> [!WARNING]` block
linked to Implementation Status; runnable examples use implemented behavior
only, and the warning is removed when implementation completes.

Navigable pages must also update `packages/docs/.vitepress/config.mts` (zh and
en sidebar/nav) and `packages/ai-jue/test/docs-contract.test.ts`. RFCs need an
index row plus an RFCs sidebar item. Markdown alone creates an orphan URL.

Stable documentation describes the current contract positively. Rejected or
removed alternatives stay in RFC decision history and do not flow back into
README, Guides, Architecture, Specifications, Reference, or Agent profiles. If
removing a sentence leaves operation, implementation, and acceptance complete,
remove it.

### Cross-client-root discovery

When the same Skill must appear under more than one Agent project root, choose
in this order (RFC-0004):

1. **Preferred**: `jue apply` materializes each Adapter Artifact.
2. **Secondary**: copy the directory into each in-repo root and keep them in sync.
3. **Last choice**: an in-repo symlink plus a checkout script that restores
   links. Windows Git defaults to `core.symlinks=false` and turns those links
   into regular files.

`jue inspect --diagnostics` reports broken, degraded, in-repo, and out-of-repo
link patterns.


## User example checks

State the source, write scope, expected preview and verification for each task. Use the same fixtures and commands in both languages. Run `node scripts/smoke-published-guides.js` to exercise npm releases in isolation. Record convergence, native discovery and invocation separately.
