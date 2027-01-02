# RFC-0011: Workflow Capability boundary

> Status: Implemented
> Related: Workflow scheduling integration and the Grok Adapter 3.2.8 integration

## Context

Workflow needs to compose Presets, Extensions, and Capabilities and expose reusable
work descriptions to a scheduler. Scheduling execution, queues, device selection,
and business state belong to the Workflow runtime. They should stay outside the
ai-jue Core conversion pipeline. Core already provides a namespaced Extension
Capability registry, schema, loader, merge, and Canonical storage path, but its
failure boundary for unclaimed values was implicit.

## Goals

1. Let Workflow descriptions be namespaced Capabilities registered by a trusted Extension and composed by Presets.
2. Keep the Canonical DSL as the only intermediate representation, with Workflow values under `CanonicalDocument.extensions`.
3. Let only an Adapter that explicitly declares the Capability or a version-bound conversion receive the value.
4. Reuse Artifact ownership, dry-run, check, rollback, and Adapter confirmation contracts.
5. Adapt the Grok Build Adapter quickly against the Jue 3.2.8 Adapter contract while keeping an independent package boundary.

## Non-goals

- Adding a scheduler, queue, timer, device router, or business state machine to Core.
- Adding a seventh stable Canonical Capability.
- Automatically writing Workflow descriptions to an Agent Artifact.
- Reporting file roundtrip or `unconfirmed` as proof that a Workflow ran.

## Alternatives

1. Add a scheduler and business branches to Core. This is direct, but it breaks the Core, Adapter, and Workflow boundaries.
2. Add Workflow fields to a built-in Capability. The cross-target semantics are incomplete and scheduling semantics leak into the Canonical model.
3. Use the existing Extension-owned Capability Registry. A Workflow Extension defines its schema, loader, and merge. A Preset references it through `ai.capabilities`, and an external Workflow reads the Canonical Extension value and executes it. This option is selected.

## Decision

Workflow enters through a namespaced Capability registered by a trusted Extension. An
Extension may register a type such as `workflow/dispatch`, while the provider owns the
specific schema. A Preset declares the source, type, version, and integrity without
executing its contents. Core loads, validates, merges, and pins the value under
`CanonicalDocument.extensions`.

When an Adapter's `capabilities` does not declare that namespaced type, Core treats it
as `unsupported` before planning a write. Only an Adapter that declares `supported` or
binds a matching conversion for the package version, scope, and Artifact may receive
the value. `--skip-unsupported` is an explicit discard choice and is never the default.

A Workflow runtime can consume the Canonical snapshot and Artifact plan resolved by
Core. Scheduling, networking, process launch, device routing, and business state stay
with Workflow. Native target confirmation remains the Adapter's `confirm()` result.
When native consumption cannot be proven, the result remains `unconfirmed`.

The Grok Adapter is maintained as an independent `ai-jue-adapter-grok` package. Its
3.2.8 contract currently declares project and user `.agents/skills` shared-skill
projection, with `.grok/skills` as a read-only inventory root. Rules, commands,
subagents, hooks, MCP, and Workflow Capabilities are not silently claimed by Grok.

## Detailed contract

- Presets declare `source`, `type`, `path`, `ref`, and optional `integrity` through `ai.capabilities`.
- Extensions register `type`, `version`, `schema.parse`, `load`, and `merge` in the immutable registry.
- Canonical stores only `extensions.<namespace>.<name>`, never target directories, scheduler state, credentials, or run results.
- An Adapter changes only owned ArtifactChange paths and cannot silently write or delete a target because it saw an unknown Extension value.
- `confirm()` confirms target-native reading or parsing only. It does not confirm that a Workflow was queued, executed, or delivered.
- Runtime credentials use placeholders and never enter Presets, Canonical, lockfiles, logs, or fixtures.

## Security and compatibility

The six stable Capability types, Preset manifest, Extension API, and Adapter API remain
compatible. An Adapter that does not declare a namespaced Capability now fails closed
instead of silently receiving it. An Adapter that consumes it must add a support
declaration or version-bound conversion and pass roundtrip, ownership, confirmation,
and second-apply zero-diff tests.

The Grok package is maintained as an independent repository candidate. This work does
not assume that a public npm package with that name already exists. Publication needs
its own version and release record, and a repository directory must never be presented
as a published npm dependency.

## Acceptance

- Presets recursively compose a Workflow namespaced Capability, and the registry validates its version and schema.
- Apply, dry-run, and check fail before planning with zero target writes when Adapter ownership is absent.
- Only explicit `--skip-unsupported` may discard an unowned Workflow value, and the report retains the unsupported diagnostic.
- The Grok Adapter passes the 3.2.8 Adapter contract, roundtrip, second-apply zero-diff, unmanaged-original preservation, project/user scope, and Artifact-boundary tests.
- Documentation distinguishes file verification, native confirmation, and Workflow execution evidence.

## Open questions

1. The dispatch schema belongs to each Workflow provider Extension. A shared schema helper waits for a second executable consumer use case.
2. Native discovery in a trusted Grok project and real model invocation require a Grok CLI environment.
