# RFC-0009: Adapter Read contract: explicit Artifacts and private output

> Status: Implemented
> Related: [Extension API](../../reference/extension-api.md)

## Context

`read`, `write`, and `confirm` receive the same Artifact target environment, but
Adapters previously chose project, Plugin, workspace, or bundle layouts on their
own. Contradictory layout markers could select the wrong native surface.
Target-private read values also had two destinations: a caller-owned output
container, or a temporary `canonical.tools` field that Canonical projection then
dropped.

This RFC defines one Adapter read contract. An explicit Artifact selection wins,
target-private data returns through a caller-owned output container, and the
Canonical document remains closed.

## Goals

1. Make explicit `artifactKind` the authoritative read-layout selection.
2. Preserve current detection and defaults when callers omit `artifactKind`.
3. Return target-private read values that cannot enter Canonical without loss.
4. Reuse the same contract primitives in built-in Adapters and fixture callers.

## Non-goals

- Adding a Capability, Artifact type, or configuration field.
- Changing the `write` or `confirm` context contracts.
- Removing native layout detection.
- Moving target-private configuration into the Canonical DSL.

## Alternatives

1. **Keep per-Adapter detection and temporary `canonical.tools`**: rejected because
   layout drift and private-data loss remain.
2. **Require `artifactKind` on every call**: rejected because it breaks existing
   auto-discovery callers.
3. **Share Artifact resolution and a caller-owned output container**: accepted.

## Decision

Core provides two shared primitives:

```ts
resolveReadArtifactKind(requested, allowed, detect, fallback)
mergeReadToolValues(context, target, values)
```

`resolveReadArtifactKind` follows three rules:

1. An explicit `artifactKind` returns immediately without running detection.
2. An explicit value outside the Adapter's supported set fails before reading.
3. When omitted, Adapter detection runs before the Adapter default.

`ReadContext.tools` is a caller-owned target-private output container. Adapters
merge native values into `tools.<target>`, preserving sibling keys for that target
and data for other targets. When the caller omits `tools`, reading proceeds and
the Adapter does not create a container. The returned `CanonicalDocument` never
contains `tools`.

## Contract

```ts
interface ArtifactTargetContext {
  artifactRoot: string;
  scope: "project" | "user";
  artifactKind?: string;
}

interface ReadContext extends ArtifactTargetContext {
  tools?: Record<string, Record<string, unknown>>;
}
```

Built-in Adapter rules:

- Claude Code accepts `project` and `plugin`. An unmarked project-scope directory
  keeps the Plugin fallback; user scope accepts project reads only.
- Codex accepts `project` and `plugin`; explicit selection wins over layout markers.
- Cursor accepts `project` and `plugin`; project-private settings enter `tools.cursor`.
- Hermes accepts `workspace`, `skill-plugin`, and the `plugin` alias. Workspace reads
  return `tools.hermes.cron`; skill-plugin reads flat Skills and their support files.
- OpenClaw accepts `workspace`, `compatible-bundle`, and existing Plugin/Bundle
  aliases. The current read contract supports workspace only; other selections fail.

`jue extension validate --fixtures` creates an isolated output container per
fixture and returns non-empty target-private data in successful results.

## Security

- Invalid explicit Artifacts fail before filesystem reads, preventing a directory
  from being interpreted as the wrong native layout.
- Target-private values stay outside Canonical and never cross Agents.
- The caller owns the output container. An Adapter merges only its target and does
  not replace sibling or unrelated target data.
- OpenClaw compatible-bundle reads fail explicitly. Hermes skill-plugin reads
  only flat Skills and their support files, excluding workspace-only data.

## Compatibility and migration

- Callers that omit `artifactKind` keep existing detection and defaults.
- Callers that omit `tools` keep receiving Canonical read results.
- Claude Code's unmarked project-directory Plugin fallback is unchanged.
- Cursor private settings could not survive the closed Canonical result; callers
  can now provide `tools.cursor` to receive them.
- Hermes and OpenClaw now fail explicitly for Artifacts they cannot read instead of
  risking a misleading read.

## Acceptance

- All five built-in Adapters regress explicit Artifact precedence and invalid values.
- Claude Code keeps the unmarked Plugin fallback and rejects user-scope Plugin reads.
- Cursor private settings enter the caller container and stay outside Canonical.
- Hermes skill-plugin reads flat Skills and support files without workspace cron.
- OpenClaw compatible-bundle reads fail explicitly; explicit workspace wins.
- Extension fixture containers remain isolated and expose non-empty private results.
- Tests, build, consistency checks, and docs build pass.

## Open questions

None. Later contract changes require a new RFC.
