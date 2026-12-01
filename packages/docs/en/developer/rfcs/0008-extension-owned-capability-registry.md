# RFC-0008: Extension-owned Capability Registry

> Status: Implemented
> Related: [Extensibility and Self-Hosting Principles](../../architecture/extensibility.md)

## Context

The Canonical DSL, `CapabilityRef`, configuration schema, and Capability source
loaders currently fix the six built-in Capability types. Extensions can register
Adapters, but they cannot provide a namespaced Capability through the same
resolution, merge, lock, and round-trip pipeline. Simply widening `type` to an
arbitrary string would let a reference pass validation without a schema, loader,
merge policy, or Adapter mapping.

This RFC defines the minimum registration contract for Extension-owned
Capabilities. It keeps one Canonical DSL and introduces no Graph, Model, IR, or
separate Extension manifest.

## Goals

1. Allow an Extension to register namespaced Capability types.
2. Reuse one Canonical DSL pipeline for source resolution, schema validation,
   merge, locking, and Adapter read/write.
3. Fail closed for unknown types, duplicate registrations, missing behavior, and
   incompatible versions.
4. Make the registration schema, loader, merge, and mapping testable through
   round-trip contracts.
5. Preserve the existing configuration and behavior of the six built-in types.

## Non-goals

- Adding a seventh stable architecture concept.
- Creating an Extension manifest, Graph, Model, or IR.
- Giving a Capability loader general file-write, network, install, or process access.
- Moving target-private fields into the Canonical DSL.
- Implementing target metadata or multi-Adapter apply selection in this RFC.

## Alternatives

### Option 1: Extend the six built-in types

Every new ability would modify a Core union, schema, and all Adapters. This is
small for one change and multiplies the change across every target.

### Option 2: Accept any `CapabilityRef.type` string

Configuration can name a new type, but no shared schema, loader, merge, lock, or
Canonical owner exists. Errors move to Adapter or write time.

### Option 3: Register namespaced Capabilities in an Extension

An Extension provides registration descriptors and execution methods. The Host
loads the registry before configuration resolution. Capability sources produce
the same Canonical DSL's Extension-owned area, while Core retains validation,
merge, lock, and execution ownership. This RFC accepts Option 3.

## Decision

Extension-owned Capabilities use a namespaced type ID:

```text
<namespace>/<name>
```

Both `namespace` and `name` are safe lowercase segments using letters, numbers,
`.`, `_`, and `-`. Built-in types remain `rule`, `command`, `skill`, `agent`,
`hook`, and `mcp`. The registry rejects built-in IDs, duplicate full IDs, and
invalid IDs.

The Canonical DSL gains one Extension-owned container while remaining one
Canonical document:

```ts
interface CanonicalDocument {
  context?: Context;
  rules?: Record<string, Rule>;
  commands?: Record<string, Command>;
  skills?: Record<string, Skill>;
  agents?: Record<string, Agent>;
  hooks?: Record<string, Hook>;
  mcp?: { servers?: Record<string, McpServer> };
  extensions?: Record<string, Record<string, unknown>>;
}
```

`extensions[namespace][name]` is Capability data, not another intermediate
representation. Its registration schema validates the value, and its Adapter
mapping declares how to produce target Artifacts. The Host rejects an unregistered
value before Canonical resolution.

The minimum registration shape is:

```ts
interface CapabilityRegistration<T = unknown> {
  type: `${string}/${string}`;
  version: string;
  schema: { parse(value: unknown): T };
  load(context: CapabilityLoadContext): Promise<T>;
  merge(left: T | undefined, right: T): T;
}

interface ExtensionDefinition {
  adapters: Adapter[];
  capabilities?: CapabilityRegistration[];
}
```

A Capability-only Extension may use an empty `adapters` array and still enters
the same Host registry bootstrap flow.

`load()` processes a source directory already resolved and checked by the Host.
The registered Capability enters Canonical through the `extensions` container.
Presets, project configuration, and Adapters use the same data. `merge()` owns
only that Capability's semantic merge. Cross-Capability precedence remains in
the existing configuration merge rules.

After loading `userConfig.extensions`, Preset dependencies, and Capability refs,
the Host builds an immutable registry and passes it to `loadCapabilityRefs` and
the Canonical validator. The registry cannot change during resolution. Missing
methods, type mismatches, schema failures, or loader values without a matching
registration fail before writing.

## Lock identity

The Capability lock includes:

- the full Capability type ID;
- a locator hash for source, ref, and path;
- the source content hash;
- the registering Extension's npm package name, version, and Capability
  registration version or hash.

Changes to Extension, schema, loader, or merge semantics change the registration
identity, so an old lock fails under `--frozen`. Built-in Capabilities keep their
existing lock semantics while the lock version is migrated.

## Security

- Extension entrypoints continue to use guarded loading. Import cannot write
  files, access the network, spawn a process, or call `process.exit`.
- `load()` receives no arbitrary filesystem root, network client, or process
  callback. The Host passes a resolved, authorized, read-only source context.
- Namespace, name, source paths, lock identity, and errors reject control
  characters, traversal, and credential content.
- Unknown types, duplicate registrations, incompatible package versions, and
  missing schema/loader/merge fail before `ArtifactChange` generation.
- Target-private fields continue through `tools.<target>` and never enter the
  Canonical `extensions` container.

## Phased implementation

### Phase 1: Core contract

1. Define namespaced types, registration, registry, and the Canonical Extension
   container in `ai-jue-core`.
2. Preserve the six built-in fields and current `CapabilityRef` behavior.
3. Add registry-aware Canonical validation that fails closed on unknown namespaces.

### Phase 2: Host resolution

1. Resolve and guarded-load `extensions` before resolving Capability refs.
2. Pass the immutable registry through Preset, project source loading, and final
   Canonical merge.
3. Add registration identity to the lock and preserve built-in lock migration.

### Phase 3: Adapter mapping

1. Add one neutral Extension Capability with two distinct Artifact mapping fixtures.
2. Let Adapters declare support levels and mappings without Core target branches.
3. Use the same Canonical Extension container for `read()`, `write()`, and `confirm()`.

### Phase 4: Self-hosting adoption

1. Make `jue-preset-internal` consume one namespaced Capability through the registry.
2. Extend `jue extension validate --fixtures` with registry schema and round-trip checks.
3. Stabilize the registry API only after two real Extensions pass the contract.

## Compatibility and migration

- Existing configuration for the six built-in types requires no changes.
- An unknown unnamespaced type continues to fail, so unimplemented input cannot
  appear successful.
- A new lock version is used when Extension-owned Capabilities are present. The
  Host reads old locks using built-in rules.
- Existing Adapters do not add repeated public fields. An Adapter without a
  mapping reports the existing `unsupported` or `degraded` state.
- Migration provides no implicit string aliases, dual writes, or bypass parser.

## Acceptance

- Unregistered, duplicate, invalid-namespace, and incomplete Capabilities fail
  before writing.
- One Extension-owned Capability resolves from file/npm source, validates,
  merges, and writes a lock entry.
- Schema, loader, or merge changes make a frozen lock fail.
- A neutral fixture passes `read(write(Canonical))` and
  `write(read(native))` round-trip contracts.
- Same-target unmanaged fields survive, and target-private fields stay outside
  Canonical.
- `jue apply --dry-run`, `--check`, and rollback reuse the existing Core executor.
- Tests, build, docs build, and docs-contract all pass.

## Open questions

1. Should a namespace bind directly to the npm package name or use a Host-derived
   stable owner ID?
2. Should schemas continue using Zod or use a library-neutral `parse` contract?
3. Does an Extension-owned Capability need native-confirmation metadata of its own?
