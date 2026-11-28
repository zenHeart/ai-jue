# RFC-0007: CLI as the seventh atomic Capability type

> Status: Proposed
> Tracking: [Issue #42](https://github.com/zenHeart/ai-jue/issues/42),
> [RFC-0002](0002-plugin-artifact-apply.md),
> [RFC-0003](0003-apply-scope-target-root.md),
> [RFC-0005](0005-directory-per-item-prune.md)

## Context

Everything a capability pack can give an Agent today is content or
configuration to be read: `rule`, `command`, `skill`, and `agent` are text,
`hook` is configuration, and `mcp` is service connection configuration. No
type expresses "an executable that must be installed onto the machine, with
a version and a lifecycle".

The concrete need (raised by the repository owner on 2026-11-28): a pack
bundles a CLI as part of a capability, and `apply` pre-installs it per scope
so the Agent receives both the instructions (such as `SKILL.md`) and a
directly runnable tool. A Skill's bundled `scripts/` only drops files with
the bundle: no `PATH` guarantee, no version locking, no per-platform binary
selection, and no uninstall coupling. Third-party CLIs today are installed
by hand or synced as whole folders, bypassing Capability references and the
lock file.

The existing `tools/<tool>/` directory is a target-private, non-Canonical
configuration pass-through: no install semantics, no lock entry, and no
cross-target consistency, so it cannot carry this capability.

This differs from the Hermes `cron` precedent: `cron` is one target's
scheduling data passed through verbatim, and its open question is whether to
adopt a target-private field. A CLI is cross-target, cross-platform
executable distribution; a target-private field would force every Adapter
to implement installation separately, which the change-amplification gate
forbids.

This RFC adds no seventh top-level concept. The closed set of six concepts
(`Capability`, `Preset`, `Canonical DSL`, `Extension`, `Adapter`,
`Artifact`) stays closed; `cli` is a new type leaf under the existing
`Capability` concept, the same path by which `mcp` became the sixth type.

## Goals

1. Add `cli` to `CapabilityType` with the `CapabilityRef` shape unchanged;
   sources and version locking reuse the existing `file:` / `npm:` /
   `github:` sources and `ai-jue.lock`.
2. Define a declarative Canonical contract for the `cli` leaf: what gets
   installed, from where, and which artifact per platform.
3. `apply` installs per scope: only referenced and selected CLIs are
   installed, install locations are defined once in Core, and Adapters do
   not implement installation individually.
4. Lifecycle follows the lock: install, update, and retirement are planned
   and reported by `--dry-run` / `--check` before any write.
5. Reuse Capability, Preset, ArtifactChange, and RFC-0005's recoverable
   delete semantics.

## Non-goals

- A seventh top-level concept, or a new `jue` subcommand (installation is
  part of `apply`).
- A general package manager: no dependency-tree resolution, no replacement
  for ecosystem tools such as npm or brew.
- Running install scripts from a source (per the Capability source spec,
  source code is never executed).
- Managing a CLI's runtime configuration or credentials (those belong to
  `tools.<target>` and the CLI itself).
- Guaranteeing a CLI can run inside a target runtime's sandbox policy
  (the sandbox belongs to the target runtime).

## Alternatives

1. **`cli` as the seventh atomic Capability type** (adopted): enters
   Canonical and the lock, consistent across targets, install semantics
   defined once in Core.
2. Extend the `tools/<tool>/` escape hatch: target-private, no Canonical
   form, no lock, one install implementation per target, violating the
   change-amplification gate.
3. Ship the binary inside a Skill's `scripts/`: no `PATH` guarantee, no
   version locking, no per-platform binary selection, no retirement
   coupling.
4. Treat it as a kind of `mcp`: a semantic error. `mcp` expresses
   connection configuration for a protocol service and installs nothing;
   stdio MCP servers in fact often need a pre-installed binary, which is
   exactly the upstream problem `cli` solves.

## Decision

Adopt alternative 1. The status is Proposed; this is not an accepted
contract and must not be implemented as one. It enters the Roadmap and
implementation only after it becomes Accepted.

## Contract

- Reference: `type: "cli"`, with fields identical to the existing
  `CapabilityRef` (`source`, `ref`, `path`, `config`, `integrity`).
- Identity: Capability name plus artifact content hash. The installed
  executable name (`bin`) must be a single safe path segment.
- Source semantics: `npm:` takes the artifact inside an exact-version
  package without running its install scripts; `github:` takes the
  artifact at a fixed `ref`; `file:` takes a local artifact. Versions are
  carried only by exact source versions or immutable refs; floating
  versions are forbidden.
- Platform selection: an optional platform map (os / arch to artifact path
  inside the source); without it, a single artifact serves all platforms.
  The map's final field placement is an open question below.
- Integrity: `integrity` is mandatory for remote sources of `cli`
  (executables are held to a stricter bar than the current general
  Capability wording); a mismatch must block.
- Install location (baseline, defined once in Core): user scope installs
  into a Jue-managed user-level directory, project scope into a managed
  directory inside the project; no system directories, no privilege
  escalation, no shell configuration changes. The final directory shape
  is an open question below.
- Scope activation: follows the existing Capability selection mechanism —
  a CLI is installed only when a Preset or project references it and the
  current `apply` selects it; unreferenced CLIs are not installed.
- Update: reuses `capability update`'s atomic update and lock refresh;
  `--frozen` forbids implicit refresh.
- Retirement: after a reference is removed, the next `apply` retires only
  lock-recorded managed artifacts, using RFC-0005's recoverable `delete`
  semantics; unmanaged same-name files are never touched.
- Conflict: if the target location already holds an unmanaged same-name
  file, planning fails before any write and reports it; nothing is
  silently overwritten.
- Planning parity: `--dry-run` and `--check` use the same plan with zero
  writes; `check` reports `missing` / `drifted` / unmanaged conflicts.

## Security

- Executable artifacts are the highest-risk surface: mandatory
  `integrity`, no floating versions, source scripts never executed, and
  only lock-verified artifacts are installed.
- Installation never escalates privileges and never writes system
  directories; only managed artifacts get the executable bit.
- Diagnostics contain only redacted paths, names, and counts — never
  credentials or artifact contents.

## Compatibility / migration

- Purely additive type: the existing six types, Presets, and the
  reference shape are unchanged; `tools.<target>` is unchanged.
- Lock entries already store a `type` field, so the new `cli` value is
  backward compatible; an older Jue reading a `cli` reference fails
  explicitly with unknown type, and implementation must document the
  minimum version.
- Once this RFC is Accepted, the `capability-source` and
  `canonical-model` specs update the atomic Capability set to seven types
  in both locales, with verification dates.

## Acceptance criteria

- Neutral fixture: one `cli` Capability referenced once per source kind;
  after `apply`, the artifact sits in the managed directory, is
  executable, and its hash matches the lock.
- Project and user scope install locations are each correct and never
  pollute each other.
- Removing the reference retires only the managed artifact; an unmanaged
  same-name file makes planning fail before any write.
- `--dry-run` / `--check` write nothing, and their reports match the real
  `apply` plan.
- Floating versions, a remote source without `integrity`, an integrity
  mismatch, and path traversal all block.
- Specs, the Adapter matrix, and implementation status are updated in
  both locales (after Accepted).

## Open questions

1. Final shape of the managed install directory: a dedicated managed
   directory, or links into an existing `PATH` directory (such as
   `~/.local/bin`); and how Skill / Agent content references the artifact
   path stably.
2. Whether `github:` sources take release assets or in-repository
   artifact paths.
3. Whether the platform map lives in `CapabilityRef.config` or as a
   top-level field of the Canonical leaf.
4. Windows artifacts (`.exe`, executable-bit semantics).
5. Convergence when several Presets declare the same CLI (the RFC-0006
   collision-planning approach may apply).
