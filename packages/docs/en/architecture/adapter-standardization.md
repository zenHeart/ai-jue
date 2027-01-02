# Adapter Standard

An Adapter is the complete conversion unit for one Agent inside an Extension.
This standard refines behavior without adding architecture concepts.

## Input and output

```text
Agent-native config ←→ Adapter ←→ Canonical DSL
                           ↓
                        Artifact
```

An Adapter declares its unique ID, Capability support, native read locations,
Artifact kinds and ownership, required permissions, and a target-native
confirmation path.

## Extension entry and capability defaults

The Extension default export is the sole runtime source of truth for Adapter
inventory, methods, and capability metadata. Core validates that export and
passes the Adapter object to apply; the package entry keeps one default export.

Core owns baselines shared by every Adapter. An Adapter declares target-native
capabilities and deviations from those baselines. `supportedScopes` defaults to
project-only; only an Adapter with verified user-native paths declares `user`.
Adding a scope therefore changes the Core contract and the Adapters that opt in,
without duplicating metadata across every package.

User reads and writes start at the home directory and use the target’s native
layout. Detect plugins from directory markers only in project scope. Direct
Adapter calls must check an explicit `artifactKind` against `scope` before
reading files, planning changes or delegating to another writer.

## Runtime negotiation and target binding (#44 target contract)

The same trusted Extension protocol applies to official and third-party
implementations. Core orchestrates probing and strategy selection; Adapters
supply target versions, available capabilities, native discovery evidence and
compatible strategies. Core owns no Agent-specific version table or branch.
Core/Extension API, extension package, Canonical Schema and target runtime
versions are independent; none substitutes for another.

- Select a verified strategy using real probes. Unknown or incompatible versions
  must not be assumed supported. An explicit offline target version permits
  planning, but must be marked unprobed and cannot establish native confirmation.
- Bind each plan to the trusted package identity and version, Adapter ID,
  target root, scope, artifactKind, selected strategy and runtime evidence.
  External conversion contributions follow the same binding. Caller mutation
  must not alter the bound target; asynchronous operations use an independent
  target snapshot while preserving the caller-owned private read outbox.
- Preview, execution and confirmation use the same target and strategy. Reject
  stale plans and confirmations after root, scope, kind, strategy or runtime
  evidence drift; probe, preview and authorize again. Binding grants no write,
  adoption, deletion, network or execution permission.
- In explicitly ordered user composition, later same-name Adapters/Skills
  override earlier entries. The actual CLI warns on stderr with the conflicting
  name and both provider identities; clean inputs produce no warning and stdout
  remains machine-readable. This applies only to explicit composition, not
  duplicate identity within an Extension, conversion-provider conflicts,
  native discovery collisions or Artifact ownership (RFC-0006 and RFC-0010).
  Recursive Preset conflict diagnostics include both declaration chains. Treat
  a direct Skill reference as a complete bundle at its explicit precedence
  layer (after Presets), reporting both declaration identities without source
  URLs or native paths. Mark self-asset overlays as composite rather than
  attributing them to a single leaf. Declaration chains are diagnostic, not write or
  deletion authority or field-level provenance.

Acceptance: official Adapters and an external fixture share the contract.
Cover two verified versions, unknown versions, offline targets, scope and
kind changes. Mutate each bound field and assert read/write/confirm reject
before callbacks; use an asynchronous barrier to prove operation-time
mutation cannot change the target. Old confirmations cannot replay across
targets or strategies; failure paths perform zero target writes. Exercise both
explicit composition orders, clean inputs and stderr/stdout separation through
the real CLI, including nested Preset declaration chains, previews with zero
target writes, and diagnostics that do not expose local paths. Distinguish
actual native confirmation from file verification.
These are pending #44 acceptance requirements, not claims of current delivery.

## Three required behaviors

| Method | Purpose | Side effects |
| --- | --- | --- |
| `read` | Agent-native config → Canonical DSL | None |
| `write` | Canonical DSL → Artifact changes | None |
| `confirm` | Confirm through the target-native path | Read-only |

These method names form the Extension API. Core executes Artifact changes.
Third-party Adapters have no interface for bypassing approved scope with
independent writes, network access, installation, or process execution.

## Conversion guarantees

```text
normalize(read(write(Canonical))) = normalize(Canonical)
```

For a target-native fixture:

```text
normalize(read(write(read(Native)))) = normalize(read(Native))
```

Output is deterministic, a second apply produces no changes, valid unmanaged
same-target fields survive, target-private fields never cross Agents, and
`unsupported` capabilities block before writing; `degraded` capabilities emit structured warnings and continue with partial conversion.

## Artifact writes and confirmation

Each change includes an exact path, operation, before/after hash, risk, and
approval. Core may modify only regions allowed by the Artifact ownership
record. Ownership conflicts block by default. Deletion, network access,
dependency installation, process execution, and user-level writes are shown
and approved separately.

## Workflow Capability boundary

Workflow scheduling descriptions enter through the existing Extension-owned Capability
Registry. A Workflow Extension owns the namespaced Capability schema, loader, and merge,
while a Preset composes it through `ai.capabilities`. Core validates, merges, and stores
the value under `CanonicalDocument.extensions`. It does not implement queues, timers,
device routing, or business state.

When an Adapter has not declared a namespaced Capability, Core treats it as `unsupported`
before planning so a business scheduling value cannot silently enter a target Artifact.
Only an Adapter capability declaration or a version-bound conversion may receive it.
Workflow execution evidence comes from the external Workflow runtime. Adapter
`confirm()` confirms target-native reading or parsing only. See
[RFC-0011](../developer/rfcs/0011-workflow-capability-boundary.md) for the decision.

Prefer the target's official parser or CLI, then a real target read path. File
existence alone does not prove Agent recognition. Missing confirmation returns
`unconfirmed`, never success.

## Minimum tests

Each Adapter first derives a capability inventory from current official
documentation, CLI/schema, and read-only probes, then builds a neutral,
offline, deterministic minimal exhaustive fixture. Tests cover every verified
Capability and aggregate Artifact kind, native read, Artifact output, both
round trips, second-apply idempotency, unmanaged-field preservation, ownership
conflicts, confirmation success/failure/unavailability, and sensitive-data
exclusion.

Use real headless reading or execution when available. Otherwise use an
official parser, validate, list, inspect, doctor, or real discovery path plus
native-fixture round-trip equality. File existence or snapshots do not prove
target usability.

## Recommended implementation pattern (a developer asset, not an architecture concept)

Multiple Agents' Capability native shapes frequently fall into a handful of
reusable forms: one flat Markdown file per named item, one directory per
item (main file plus attachments), a single managed-block coexistence file,
or a JSON file with an owned key replaced or removed; without a key, Jue
deep-merges the whole file. `packages/ai-jue-core/src/
capability-mapping.ts` provides declarative factories for these four shapes
plus generic `read`/`write` composition functions, so an Adapter declares
each Capability's mapping instead of hand-writing parse/serialize logic per
Capability; read and write for one Capability are derived from the same
declaration and are inverse by construction, not by convention. This is
Adapter-internal implementation tooling, not a seventh architecture concept.
Usage guidance and when to hand-write instead live in
`packages/jue-preset-internal/skills/adapter-creator/`.

## Artifact granularity trade-off

One Adapter may produce multiple Artifact kinds for the same Agent (e.g.
Claude Code's project-native config vs. a Plugin); a selector like
`artifactKind` is Adapter-internal, never enters Canonical, and is never
promoted to a public concept. Whether to add a new Artifact kind is decided
by a downstream Gate's acceptance criteria, not by "the Agent ecosystem has
this, so we should support it":

- A Plugin is explicitly required as native-verification evidence by
  JUE-109/110 (`claude plugin validate` must pass), so generating a Plugin
  manifest is in the current problem domain and must be implemented.
- A coarser "package of Artifacts" form like a Marketplace/aggregate index
  is implemented only when a Gate explicitly requires it (e.g. R5's
  ai-assets needing to ship several Presets as one distributable unit).
  Building it before any Gate calls for it is speculative scope, even when
  the target Agent officially supports the concept.
- Composition is already closed across two layers — Preset (Capability
  composition) and Artifact (different output forms of the same Preset).
  "Multiple Artifacts composed into one larger Artifact" is still an
  Artifact-layer concern expressible with existing concepts; it needs new
  *implementation*, not a new concept, and only once a real acceptance
  criterion calls for it.
- The test: can a proposed new Artifact kind or field be pointed at a
  specific Delivery Plan task's completion evidence? If not, it doesn't get
  built yet.

Run `npm run generate:matrix` to refresh both [support tables](../agents/index.md#matrix) from the composed Adapter declarations and project output contracts. Verify actual client loading separately.
