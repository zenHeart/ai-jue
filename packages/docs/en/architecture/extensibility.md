# Extensibility and Self-Hosting Principles

ai-jue must let new Capabilities, Agents, and Artifact forms reuse one
conversion pipeline. Adding a target must not require target-specific branches
in Core, the CLI, or existing Adapters.

## 1. Semantic roles

The system uses six stable concepts for the extension contract. Agent and
Plugin describe the target role and an Artifact form. They do not create a
second runtime model.

| Role | Responsibility | Owned by |
| --- | --- | --- |
| Capability | An atomic ability an Agent can use | Canonical DSL or an Extension-owned registry |
| Agent | The host environment being adapted | Adapter metadata and native mappings |
| Adapter | Converts Capabilities between Canonical DSL and Agent-native surfaces | Extension |
| Artifact | A capability set or physical output consumed by an Agent | Adapter-declared Artifact strategy |
| Preset | Composes, versions, and distributes Capabilities under the DSL contract | Preset package |
| Extension | Registers Adapters, Capability mappings, and Artifact strategies as executable code | npm package |

Agent is the identity of the target being adapted. Adapter is the conversion
boundary between the target and semantic data. Plugins, Bundles, config files,
and directories are Artifact forms. Presets compose declarative assets.
Extensions provide executable behavior. Their trust boundaries remain separate.

## 2. Invariants

### 2.1 Core provides mechanisms

Core owns Canonical validation, extension registration, Artifact changes,
authorization, atomic execution, rollback, and confirmation results. Core does
not know Claude, Codex, or any other Agent name, layout, CLI command,
or Plugin rule.

### 2.2 Adapters describe themselves

An Adapter declares its Agent identity, config key, aliases, Artifact kinds,
default Artifact, discovery hints, Capability support levels, and confirmation
path through the public contract. The CLI consumes this metadata instead of
maintaining a second Agent table.

### 2.3 Capabilities use registration

The six built-in Capability types remain the portable baseline. An Extension
may register namespaced Capability schemas, source loaders, merge strategies,
and Adapter mappings. Extension Capabilities use the same Canonical
intermediate layer and ArtifactChange contract. They do not bypass Core with
target-specific top-level fields.

### 2.4 Artifacts use strategies

An Adapter may declare multiple Artifact strategies. A strategy composes
Capability mappings into target output and declares scope, ownership, risk,
authorization, and confirmation. Aggregate Plugins and Bundles compose mappings
through the strategy contract. They do not import a concrete Agent package as
an implicit dependency.

### 2.5 Extensions may contain multiple Adapters

An Extension is an executable package, not one Agent. A package may register
multiple Adapters. Users select a target by Adapter identity, and Core resolves,
executes, and confirms each Adapter independently.

### 2.6 Self-hosting loop

ai-jue itself uses the same mechanism as external users:

```text
jue-preset-internal
        ↓
commands / rules / skills / hooks / agents
        ↓
jue.config.js + Canonical DSL
        ↓
Extension / Adapter
        ↓
Development Artifacts for Jue
```

Internal governance, Adapter authoring, test contracts, and documentation
contracts must come from Presets and Extensions rather than project names,
paths, or target branches hardcoded in the CLI.

### 2.7 Development capability set

ai-jue provides a reusable capability set so a new Capability or Agent enters
the same pipeline with minimal project-specific knowledge:

| Capability | Common entry point | Purpose |
| --- | --- | --- |
| Adapter authoring | `jue-preset-internal/skills/adapter-creator` | Guide Capability mappings, Artifact generation, round trips, and native confirmation |
| Adapter contract tests | `ai-jue-core/testkit` | Reuse equivalence, idempotency, field-preservation, security, and change-shape tests |
| Artifact execution | `ArtifactChange` and the Core executor in `ai-jue-core` | Centralize authorization, path boundaries, atomic writes, and rollback |
| Extension validation | `jue inspect --extension` | Validate npm Extension metadata, guarded loading, and real fixtures |
| Preview and CI | `jue apply --dry-run`, `jue apply --check` | Review changes before writing and verify drift and confirmation in CI |
| Contract synchronization | Governance rules and documentation contracts in `jue-preset-internal` | Keep README, Architecture, Reference, Spec, and implementation status aligned |

In `ai-jue-core@3.2.7`, `ai-jue-core/testkit` removes its own temporary directories after each case, including failed assertions. The caller retains the native fixture directories. Finish inspecting generated files before `confirmNatively` returns.

Use `defineOutputLifecycleSuite` from `ai-jue-core/testkit` with a built CLI entry, an installed Extension, two complete configurations and the native path with optional JSON keys. Compare the omitted copy, explicit retirement, restoration and unaffected neighbors in an isolated project. See `packages/ai-jue/test/output-lifecycle.test.ts`.

These capabilities use the same Extension and Preset workflow. A new
Capability should reuse an existing entry point first. Extend the public
mechanism through an RFC when the current contract cannot express it.

### 2.8 Simplicity gates

Extensibility comes from stable boundaries and a small contract surface. Every
extension follows these constraints:

- One fact has one owner. Adapter metadata is the single source for target and
  Artifact selection.
- Adapters stay thin. Capability mappings use declarative tables and existing
  Core combinators.
- Extensions reuse npm metadata and existing APIs. They do not create a second
  manifest, registry, or intermediate representation.
- Promote local code into a public mechanism only after a second real use case
  proves that it is reusable.
- A new target normally adds an Extension, Adapter, mappings, and contract tests
  without a target branch in Core.
- Each module keeps one clear responsibility. Conversion, diff execution,
  authorization, and native confirmation belong to their respective layers.

Code review removes duplicate branches and parallel sources of truth before it
adds abstraction. A layer justified only by a possible future use requires a
current second use case and an executable test.

## 3. Minimal path for a new target

Adding an Agent or Artifact form should require only:

1. Create or reuse an Extension package.
2. Register Adapter metadata.
3. Declare native Capability mappings and Artifact strategies.
4. Reuse Core change execution, authorization, rollback, and confirmation.
5. Add Canonical round-trip, idempotency, unmanaged-field, security, and native confirmation tests.
6. Update the Agent profile, Extension documentation, and implementation status.

If the change requires a Core target-name table, a CLI alias table, an Artifact
mapping table, or a dependency on another concrete Adapter package, the extension
boundary still contains hard coupling and must be recorded as a blocker.

## 4. Current implementation audit

| Priority | Gap | Location | Done when |
| --- | --- | --- | --- |
| P2 | The CLI keeps one `claude-code` compatibility alias; package discovery, metadata aliases, and footprints resolve from Adapter metadata | `packages/ai-jue/src/adapter-discovery.ts` | Remove the branch when the legacy alias retires |
| P2 | `artifact-kind.ts` keeps static fallback for legacy direct calls while runtime resolution prefers Adapter metadata | `packages/ai-jue/src/artifact-kind.ts` | Remove the fallback after all external calls migrate, with Artifact strategies fully owned by Adapters |
| Fixed | Extension-owned Capabilities enter the same Canonical DSL through a namespaced registry | `packages/ai-jue-core/src/capability-registry.ts`, `packages/ai-jue/src/capability-source/index.ts` | Resolution, schema validation, merge, mapping, and lock identity use the same registry snapshot |
| Fixed | OpenClaw `compatible-bundle` selects an Extension through target-private `tools.openclaw.bundleAdapter`; legacy `bundleFormat` is migrated to an explicit provider during generic normalization | `packages/ai-jue-adapter-openclaw/src/write.ts`, `packages/ai-jue/src/normalize.ts` | The Adapter consumes the explicit strategy |
| Fixed | apply and inspect support `package#adapterId` selection for multi-Adapter Extensions | `packages/ai-jue/src/extension-loader.ts`, `packages/ai-jue/src/commands/apply.ts`, `packages/ai-jue/src/commands/inspect.ts` | Multi-Adapter Extensions are selected by identity, and diagnostics and apply use the same Adapter |
| Fixed | `apply` discovery reads package names first and imports only explicitly selected or trusted Adapters | `packages/ai-jue/src/adapter-discovery.ts`, `packages/ai-jue/src/commands/apply.ts` | Unselected packages do not execute; local paths keep their declared identity; footprint installation snapshots match metadata |
| P2 | Self-hosting mainly generates assets through `jue-preset-internal`, while CLI and docs retain target-specific paths | `packages/jue-preset-internal`, `packages/ai-jue/src` | Internal rules, commands, test contracts, and Extension metadata use the public extension mechanism |
| P2 | README and Architecture describe generic adaptation without showing these implementation boundaries at the entry point | `README.md`, `packages/docs/developer/implementation-status.md` | Vision, target contract, current facts, and blockers are presented separately |

## 5. Review gates

Before merging an extension, prove that:

- Core and the CLI add no target-specific branch.
- The Extension installs, loads, validates, and rolls back independently.
- Adapter metadata is the sole source for target and Artifact selection.
- A new Capability does not require every existing Adapter to repeat the same declaration.
- Aggregate Artifacts do not import another concrete Agent Adapter.
- Self-hosted assets can be regenerated through the same Preset, Canonical DSL, Extension, and Adapter path.
- Unimplemented and unconfirmed states match in documentation and CLI output.
