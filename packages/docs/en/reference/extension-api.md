# Extension API Reference

An Extension's default export returns Adapters through `defineExtension()`:

```ts
export default defineExtension({
  adapters: [openclawAdapter]
});
```

The default export is the Extension's only runtime entry. Package entries keep
one default export; `read`, `write`, `confirm`, and capability metadata are
members of the returned Adapter. An Extension may contain multiple Adapters.
Users select a target by Adapter identity, and Core resolves target context,
Artifact changes, and confirmation per Adapter.

For a multi-Adapter package, select an `apply` target by `package#adapterId` or Adapter metadata alias. A single-Adapter package accepts its package name. For diagnostics and fixtures, use `inspect --extension <package> --adapter <id>`. Choose an Adapter ID, config key or alias that identifies one Adapter in that package.

Suppose your team bundles two Adapters and a shared `team/badge` capability in `team-provider`. Trust the package with `extensions: ["team-provider"]` in `jue.config.js`. Run `jue apply --adapter team-provider#one --adapter team-provider#two --dry-run` to review both targets. Substitute your package name and IDs.

`extensions` grants trust at the package level. Use `#adapterId` to select a target. Selections from the same installation share one capability registration. Identical types from different directories still conflict, even when package names and versions match. Check their origins and keep one provider.

Module import performs no file write, network access, process execution, or
global mutation. npm `peerDependencies` declares the consumer-compatible
`ai-jue-core` version, while `devDependencies` repeats the same bounded range
for local builds; `exports` declares the entrypoint. An Adapter does not put
`ai-jue-core` in runtime `dependencies`, which would install a second Core.

The Host resolves Extensions with Node's project-local-first order and validates
the package name, version, resolved path, and `ai-jue-core` peer range before
importing the entrypoint. A missing, invalid, or Host-incompatible range fails
closed; the Host neither falls back to another Adapter copy nor rewrites
dependencies. `apply`, `inspect --extension <package> --fixtures <dir>`, and `inspect --diagnostics` use
the same resolution result.

## `defineExtension`

```ts
interface ExtensionDefinition {
  adapters: Adapter[];
  capabilities?: readonly CapabilityRegistration[];
}

interface CapabilityRegistration<T = unknown> {
  type: `${string}/${string}`;
  version: string;
  schema: { parse(value: unknown): T };
  load(context: CapabilityLoadContext): Promise<T>;
  merge(left: T | undefined, right: T): T;
}

interface CapabilityLoadContext {
  name: string;
  ref: CapabilityRef;
  sourceDir: string;
}

declare function defineExtension(
  definition: ExtensionDefinition
): ExtensionDefinition;
```

Extension name, version, and entrypoint come from npm `package.json` and are not
repeated. `capabilities` registers namespaced Capability schemas, loaders, and
merge functions. A Capability-only Extension may use an empty `adapters` array.
An Extension with neither Adapters nor Capabilities fails validation.
`adapter.id` is process-wide unique. Conflicts fail.

A Workflow provider can register a namespaced Capability such as
`workflow/<name>`, which a Preset composes through `ai.capabilities`. Core validates,
recursively merges, and stores the value in `CanonicalDocument.extensions`; it does
not execute scheduling. A value that is absent from an Adapter's `capabilities` and
from version-bound conversions blocks before write planning as `unsupported`. See
[RFC-0011](../developer/rfcs/0011-workflow-capability-boundary.md).

To replace an implementation, keep just one provider of that ID in `extensions`,
or explicitly order the providers there: the later provider wins and the Host
reports both origins. For project configuration, `jue apply --adapter <id>`
matches the selected Adapters before trying conventional package names. An
explicit selection of a shadowed provider or a package outside the allowlist
fails before target writes; ambiguous aliases and duplicate IDs within one
package are errors. The packed consumer smoke installs the official Codex package
alongside a third-party provider of the same ID, verifies the selected
provider's distinctive Artifact, reverses the explicit order, and checks
shadowed selections and an empty allowlist. It also verifies the replacement
after removing the official package from the disposable installation.

For `jue apply --from <source> --adapter <target>`, list both packages in `extensions` when you use an allowlist. Select the source by ID, alias or `package#adapterId`. Jue resolves packages relative to the configuration and reads native files from the workspace. It validates namespaced values from `read()` against the registered schemas before passing them to the target. An undeclared source, an unknown capability or an invalid value stops the conversion before writing.

## `Adapter`

Declare relative paths in `metadata.skillRoots`. Use `categorized` for a single category layer. Set `readsProjectInstructions` when a project consumes the root `AGENTS.md` directly. The host keeps the original instructions outside the managed block.

```ts
interface Adapter {
  id: string;
  capabilities: CapabilitySupport;
  metadata?: AdapterMetadata;
  supportedScopes?: readonly ("project" | "user")[];

  read(context: ReadContext): Promise<CanonicalDocument>;
  write(
    canonical: CanonicalDocument,
    context: WriteContext
  ): Promise<ArtifactChange[]>;
  confirm(
    results: ArtifactResult[],
    context: ConfirmContext
  ): Promise<Confirmation>;
}

interface AdapterMetadata {
  aliases?: readonly string[];
  configKey?: string;
  artifacts: readonly { id: string; aliases?: readonly string[] }[];
  defaultArtifact: string;
  discovery?: readonly string[];
  readsProjectInstructions?: boolean;
  skillRoots?: Partial<Record<"project" | "user", string>> & { categorized?: boolean };
}

interface ArtifactTargetContext {
  artifactRoot: string;
  scope: "project" | "user";
  artifactKind?: string;
}

interface ReadContext extends ArtifactTargetContext {
  tools?: Record<string, Record<string, unknown>>;
}

interface WriteContext extends ArtifactTargetContext {
  toolsConfig?: Record<string, unknown>;
  artifactWriter?: (
    canonical: CanonicalDocument,
    context: WriteContext
  ) => Promise<ArtifactChange[]>;
  pluginManifest?: {
    name: string;
    version: string;
    description?: string;
    author?: { name: string; email?: string; url?: string };
    variables?: Record<string, unknown>;
  };
}

interface ConfirmContext extends ArtifactTargetContext {}
```

The target Extension contract uses Adapter metadata for Agent identity, aliases,
Artifact kinds, the default Artifact, and discovery hints. Capability mappings
come from `capabilities`, and confirmation comes from `confirm`. The current
TypeScript `Adapter` keeps metadata optional during migration, and all built-in
Adapters provide it. When metadata is omitted, the Host keeps only the generic
`project` default and accepts only `project` and `auto`; target-specific defaults
and aliases must be declared through metadata. The CLI and Core use the same
metadata. The footprint installation snapshot for missing official packages is
generated from built-in metadata and checked for parity.

`read` converts Agent-native config to the Canonical DSL. `write` computes exact
Artifact changes without mutating state. Core validates and executes approved
changes. An Extension receives no general write, install, network, or process
callback; side-effecting Artifacts use Core-supported kinds and approval
policies. `confirm` uses the target Agent's parser, CLI, or real read path.

`ArtifactTargetContext` is the only target environment Core passes after
resolution and validation. `read`, `write`, and `confirm` receive the same
required `scope` and `artifactRoot`; an Adapter does not default scope or keep a
second root field. An explicit `read.artifactKind` wins over Adapter detection,
and an invalid value fails before reading. `ReadContext.tools` is a caller-owned
target-private outbox: Adapters merge native values that cannot enter Canonical
into `tools.<target>` and never write them back to `CanonicalDocument`. Reads
continue normally when the caller omits `tools`. `toolsConfig` and
`pluginManifest` remain target-private and apply only to the current Artifact
conversion. `artifactWriter` is a generic Host-injected composition callback.
It lets an aggregate Artifact reuse another Adapter's writer without importing
a concrete Agent package.

`supportedScopes` defaults to `["project"]`; an Adapter declares it only when
it safely maps an additional apply root. Core exclusively owns scope defaulting
and authorization. A project-only Adapter omits `supportedScopes`, while its
methods still receive Core's resolved `scope: "project"`. Adding a scope changes
the Core type and validation once, then only the Adapters that support that scope.

Same-target writes preserve valid unmanaged fields. Supported semantics satisfy
`read(write(Canonical))` round trips. Target-private fields never cross Agents.

## `ArtifactChange`

```ts
interface ArtifactChange {
  target: string;
  kind: "create" | "update" | "delete";
  ownership: "full" | "managed-block" | "merged-keys";
  scope: "project" | "local" | "user";
  path: string;
  beforeHash: string | null;
  afterHash: string | null;
  content?: string | { content: string; encoding: "utf8" | "base64" };
  ownedKeys?: readonly string[];
  risk: "low" | "medium" | "high";
  requiresApproval: boolean;
  atomicState: "planned" | "applied" | "rolled-back" | "failed";
}
```

`ownership` records how much of the path an Adapter controls: `full` means Jue
owns the whole file (safe to fully overwrite); `managed-block` means Jue owns
only the content between `AI-JUE:START/END`, with the rest of the file left to
the user; `merged-keys` means Jue owns specific top-level keys in a JSON/YAML
document and must declare them through `ownedKeys`. Missing `ownedKeys` blocks.
Whole-file deep merge lists the incoming top-level keys as `ownedKeys`.
`atomicState` tracks
this change's lifecycle as Core executes it;
a batch of `ArtifactChange`s either all reach `applied` or all roll back to
`rolled-back` on any failure, never a partial write. `beforeHash` must be
`null` when `kind` is `create`; `afterHash` must be `null` when `kind` is
`delete`; both must be present when `kind` is `update`. `content` is the
actual bytes Core writes: it must be present with a hash matching `afterHash`
when `kind` is `create`/`update`, and must be omitted when `kind` is
`delete`. `path` must be safe and relative to the current `artifactRoot`.

## Results and errors

```ts
interface ArtifactResult {
  change: ArtifactChange;
  applied: boolean;
}

interface Confirmation {
  target: string;
  status: "confirmed" | "unconfirmed" | "failed";
  evidence?: string;
}
```

`Confirmation` distinguishes `confirmed`, `unconfirmed`, and `failed`; a
missing confirmation path is never `confirmed`, and a `confirmed` status must
carry redacted `evidence`.

Errors include stable `code`, stage, Adapter ID, actionable `remediation`, and
redacted details. Extensions never swallow errors or only log them.

Every Extension package, including a local directory, must declare a nonempty package name and a valid concrete semantic version. Missing or malformed identity is rejected before any selected Extension entry executes; directory names and placeholder versions are not registration identities.

An Extension entry must be a real file inside its declared package. Reject entries outside the package root (including symbolic links) and directory entries before executing any selected Extension entry. This check is not dependency-graph isolation or installed archive integrity verification.

A bare npm package name resolves through Node’s installed-package search order, never an implicit same-named project directory. The resolved manifest name must match the selected npm name. Use an explicit relative path (for example ./vendor/extension) or an absolute path for a local directory. Reject a mismatched identity before executing an entry.

For a reproducible external consumer check, build the CLI and Core, then run
`node scripts/smoke-packed-extension.js` from the repository root. This opt-in
smoke test installs fresh Host and Extension archives in an isolated project
using the public npm registry for dependencies. Verify both native-file
conversion directions, committed package-lock replay via `npm ci --offline`,
and rejection of a mismatched installed Extension version without changing
the target. This is file-level evidence, not real Agent confirmation or
verification of arbitrary installed package bytes.

### Conversion version selection

Contributed conversions match the selected Adapter's actual package name, exact package version, Adapter ID, scope and Artifact. Independent implementations may support different Adapter package versions for the same Capability; an unknown version must not imply compatibility. The Capability registration version must match exactly. Once bound, the selected identity and read/write handler references remain fixed for the run even if the original declaration is modified. This does not freeze internal handler state or establish target Agent version detection.
