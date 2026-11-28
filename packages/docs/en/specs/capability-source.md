# External Capability Reference Specification

> Status: Partial
>
> [!WARNING]
> `source`, `type`, `ref`, and `path` resolve as defined on this page, and each
> reference resolves exactly one leaf Capability. When `integrity` (SRI, such as
> `sha256-<base64>`) is declared, archive bytes are verified on both fresh fetch
> and cache hit and any mismatch blocks resolution; omitting `integrity` remains
> permitted. See [Implementation Status](../developer/implementation-status.md).

`capabilities` references one external Capability. It is a Canonical DSL input
field, not an architecture concept or arbitrary conversion extension point.

```js
export default {
  capabilities: {
    review: { source: "file:./vendor/review", type: "skill" }
  }
};
```

Presets use the same shape under `package.json#ai.capabilities`. Required fields
are `source` and `type`; `ref`, `path`, and `integrity` apply when needed.
`type` is one of `skill`, `agent`, `command`, `rule`, `hook`, or `mcp`. Each
reference resolves exactly one Capability; use a Preset for a collection.
Publishers normalize third-party content before distribution; Jue never
executes source scripts while resolving it.

An exact `npm:<name>@<version>` source first checks whether the declaring
Preset (or project) lists `<name>` as a direct dependency. If it does, Jue
resolves that package with Node package resolution from the declaring package
directory, verifies the installed `name` and exact `version`, then applies
`path`. If the package is not installed or is not a direct dependency, the
existing exact-version `npm pack` path remains the fallback.
`npm:file:<archive.tgz>` and `file:` are unchanged. Nested Presets resolve from
their parent Preset package directory, not only the process cwd.

A `skill` source uses `SKILL.md` as its primary document and preserves paths
and bytes from `references/`, `scripts/`, `assets/`, and other root-relative
sidecars. `package.json`, cache archives, symbolic links, hard links, and
device files do not enter the Skill bundle.

Resolution merges recursive Presets, references, declarative directories, then
project overrides. References are leaves.

`ai-jue.lock` records the schema version (`version: 1`) and, per Capability,
`type`, `sourceType`, `locatorHash`, and `contentHash` with raw local paths and
URLs redacted:

- **Non-`--frozen` mode**: `ai-jue.lock` acts as a resolution record. Write
  commands (`jue apply`, `jue capability update`) write or update `ai-jue.lock`
  after resolution and remove a stale lock when zero Capabilities are resolved;
  read-only modes (`--dry-run`, `--check`, `jue inspect`) leave `ai-jue.lock`
  unchanged.
- **`--frozen` mode**: enforces reproducible resolution against the existing
  `ai-jue.lock`. Resolution reads and validates `ai-jue.lock` beforehand,
  rejects floating `github:` references without `ref`, and compares every
  resolved Capability's `contentHash` (as well as recorded `locatorHash`,
  `type`, and `sourceType`) against `ai-jue.lock`. A missing lock, corrupted
  lock, missing entry, or hash mismatch blocks resolution, and `--frozen` leaves
  `ai-jue.lock` unchanged.

`capability update [id]` forces re-resolution and rewrites `ai-jue.lock`. Path
traversal (including `..`, leading `/`, or `\`), symbolic links, hard links,
device and FIFO archive entries, unknown types, floating `npm:` versions, remote
fetch timeouts or oversized archives, `integrity` mismatches, literal
credentials, and corrupted locks must block resolution. Contract tests cover
determinism, `integrity` verification, `--frozen` lock enforcement, archive and
fetch hardening, update behavior, and sensitive-data redaction.
