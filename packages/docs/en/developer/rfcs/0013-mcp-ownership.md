# RFC-0013 · MCP server ownership

> Proposed · [Issue #22](https://github.com/zenHeart/ai-jue/issues/22) · [RFC-0010](0010-shared-assets-and-runtime.md)

## Context

A developer wants to add one team MCP server to personal settings. Other servers are already configured and a local definition may share the same name. The developer needs to identify what Jue changed and retain subsequent manual edits during recovery.

## Goals and exclusions

Preview one `mcp.servers` selection across user targets and define authority for additions, renames and removals. Consumers supply server definitions. Verify registration, trust and actual connectivity in each client.

## Alternatives and proposed decision

- Replacing a whole table assumes exclusive control and risks losing other servers.
- Field-level merging may pass old environment variables to a new command.
- Compare complete definitions and track ownership per server. An omitted name means leave it alone. Removal requires a separate confirmation whose interface remains open.

## Contract

| State | Proposed action |
| --- | --- |
| Missing server | Preview an addition and record ownership with the configuration write |
| Identical local entry without a receipt | Reuse it and preserve the original ownership |
| Different entry without a receipt or with local edits | Report a conflict in preview and stop before writing. Allow the user to choose a different name |
| Current definition matches a valid receipt | Replace the named definition as a unit and preserve unrelated servers and settings |
| Explicit removal or rename | Show the old name and affected targets, then recheck ownership and content after confirmation. Stop on drift |

The Adapter owns the destination, format, scope and native confirmation. Core uses the existing Artifact transaction. Keep receipts on the device with target, scope, relative path, server identifier and a protected digest. Preview and check leave files untouched. A preflight error blocks the batch. Execution failure restores both settings and receipts.

## Security and migration

Existing entries belong to the user by default. Reject escaping paths, scope mismatches, invalid configuration and literal credentials in sources. Limit diagnostics to target, scope, operation and redacted identifiers. Keep sensitive settings and receipts local. Previously overwritten entries require a trusted backup.

## Acceptance

- Exercise two synthetic servers with Codex, Claude Code, Agy and WorkBuddy. Cover empty settings, partial updates, collisions, concurrent edits, removal, rollback and a clean second apply. Record configuration and native connections separately.
- Assess Kimi, Grok Build and OpenCode individually after obtaining version-specific official references, isolated home fixtures and native readback. Report `unconfirmed` per target and evaluate skills separately.

## Open questions

Should a collision stop by default and require explicit adoption of an existing definition? Should removal require a separate confirmation during `apply`? Should multi-target failures always roll back the whole batch?
