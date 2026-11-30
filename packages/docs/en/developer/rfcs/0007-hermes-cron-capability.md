# RFC-0007: Hermes Cron Capability boundary

> Status: Accepted
> Related: [JUE-303 Hermes Adapter](https://github.com/zenHeart/ai-jue/issues/303)

## Context

Hermes stores scheduled jobs in workspace `cron/jobs.json`. A job combines a
schedule, delivery mode, and enabled state, so the six stable Capability types
do not express the complete shape. This data belongs to the Hermes Adapter's
target-private configuration under `tools.hermes.cron` and does not enter the
Canonical DSL.

## Goals

1. Define a verifiable target-private configuration representation for Hermes jobs.
2. Preserve unknown job fields and the complete job set supplied in the target-private value.
3. Reuse Adapter, ArtifactChange, scope, dry-run, check, and rollback contracts.

## Non-goals

- Changing the names or semantics of the six stable Capability types.
- Executing schedules, delivering network messages, or enabling jobs in `write()`.
- Declaring `cron` a stable public Capability.

## Alternatives

1. **Add a seventh atomic Capability** with its own schema and Adapter mappings.
2. **Keep a Hermes target-private field** under `tools.hermes`, parsed and written
   only by the Hermes Adapter.
3. **Map to an existing Capability**. Rule, Command, Skill, Agent, Hook, and MCP
   cannot express the combined schedule, delivery, and job identity semantics.

## Decision

Option two is accepted. `tools.hermes.cron` is a Hermes Adapter target-private
field, and workspace Artifact `write()` maps it to `cron/jobs.json`. `read()`
returns only the six Canonical Capabilities and `context`, so Hermes cron data
does not enter the cross-Agent DSL. skill-plugin and other non-workspace
Artifacts reject cron explicitly instead of dropping it silently.

## Security and compatibility

Parsing and writing must reject literal credentials, path separators, control
characters, and empty job identities while preserving unmanaged fields.
Generated job files must not be treated as proof that a job ran or was enabled.

## Acceptance

- A neutral fixture covers full job writes, unknown-field preservation,
  idempotency, and rollback on failure.
- `jue apply --dry-run` and `--check` are zero-write and report `cron/jobs.json`.
- Stable docs and the Extension API do not list `cron` as a Canonical Capability.

## Open questions

1. Is a native confirmation path required to distinguish file generation from
   job enablement?
