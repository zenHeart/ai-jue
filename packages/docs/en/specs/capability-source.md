# External Capability Reference Specification

```js
export default {
  capabilities: {
    review: { source: "file:./vendor/review", type: "skill" }
  }
};
```

Presets use the same shape under `package.json#ai.capabilities`. Required fields
are `source` and `type`; `ref`, `path`, and `integrity` apply when needed.
Choose a built-in `type` (`skill`, `agent`, `command`, `rule`, `hook` or `mcp`) or a registered namespaced type. Each reference selects one Capability. Use a Preset for a collection.

For a type such as `team/badge`, declare the [trusted Extension](../reference/extension-api.md) in the project. Jue uses its registered loader, schema and merge function to read, validate and combine values. Check how the target Adapter maps that type. The source directory supplies data only.
Before resolving any selected reference, validate all selected declarations and
require each namespaced type in the trusted registry. Unknown types must not
trigger source fetching, cache creation or loader execution for the batch.

For `type: "mcp"`, the reference name selects one server from `mcp.json` or, when that file is absent, `package.json`. Supply a local `command` or a remote `url`. Check the exact name in the declared server map. Only a package with a `bin` entry and no MCP declaration uses the default `npx` command. [Preview one connection](../guide/creating-a-preset.md).

Jue reads public `github:` archives anonymously. For private sources, prefer an [installed direct dependency](../guide/local-preset-development.md#private-preset).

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
project overrides. References are leaves. A direct Skill reference replaces
the complete same-name inherited bundle with a conflict warning; inline
field overrides retain their existing layered semantics.
Verify project and nested Preset references using CLI preview, apply, check
and local-edit protection; composition precedence does not authorize
overwriting a locally modified target.
Even an unchanged managed target does not grant implicit permission to delete
old attachments when the winning source changes. Reject a switch that would
remove old attachments without changing the target or local runtime records.
Restoring the original declaration permits checking it again.

[Frozen input requirements](../reference/cli/capability.md)

The trusted registry fixes each registered type, version, owner and handler reference for the current resolution. Mutating the original declaration or a returned registration must not change the registered identity or replace its handlers. Handler-internal state is outside this guarantee; the in-process registry is not a sandbox.
