# RFC-0013 · MCP server ownership

> Proposed · [Issue #22](https://github.com/zenHeart/ai-jue/issues/22) · [RFC-0010](0010-shared-assets-and-runtime.md)

## Context

A developer wants to add one team MCP server to personal settings. Other servers are already configured and a local definition may share the same name. The developer needs to identify what Jue changed and retain subsequent manual edits during recovery.

### What a native check can change

On 2026-12-22 we tested macOS clients in separate temporary homes with a local synthetic stdio server. The server logged method names only. These observations concern the clients. Jue support for these targets remains `unconfirmed`.

| Client | Reproduction | Observed result |
| --- | --- | --- |
| Grok 1.0.116 | Follow `grok mcp add --help` with user scope. Run `grok mcp list --json`, then `grok mcp list-tools`. | The CLI wrote `[mcp_servers.jue-check]` in `~/.grok/config.toml`. The server recorded `tools/list` and the CLI displayed the fixture tool. Removal restored the empty list. |
| OpenCode 1.18.34 | Test [local servers](https://opencode.ai/docs/mcp-servers/) under `mcp.servers` and directly under `mcp` in [user configuration](https://opencode.ai/docs/config/). Run `opencode mcp list`. | Both layouts started the process and requested `tools/list`. Without `$schema`, the command added it. With it present, the file stayed byte-identical. When both layouts defined the same name, only the direct entry started in either key order. Distinct names started both processes. |
| Kimi Code 2.1.1 | Place a [user definition](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp) in `~/.kimi-code/mcp.json`. Run `kimi doctor`, then initialize ACP and request `session/new`. | Doctor returned zero without reporting this file. Session creation required login. The server received no handshake. |

Keep preview and drift checks independent of native commands that can run code or change configuration. Before a separate connection test, show the exact server and possible side effects. Treat simultaneous definitions in two layouts as ambiguous until reviewed.

### Handing off a paused server

A teammate wants to keep a definition and start the service later. Matching files alone can leave the new client free to start the process during tool discovery.

On 2026-12-22 we swapped the states of two local stdio servers in isolated macOS homes. The servers logged startup and method names only. No model ran.

- [Codex MCP](https://developers.openai.com/codex/mcp/) uses `enabled = false`. After the [#131 candidate](https://github.com/zenHeart/ai-jue/pull/131) wrote user TOML, Codex 0.179.0 app-server started only the active server. The returned tool marker matched that server’s log in both runs.
- [Claude Code](https://code.claude.com/docs/en/mcp#disable-a-server-without-removing-it) records the `/mcp` choice per project. We loaded the generated project file explicitly in 2.1.353 with `--bare --strict-mcp-config --mcp-config .mcp.json`, initialized the client and requested MCP status. The server marked `disabled: true` received `tools/list` in both runs. Other loading paths need separate checks.

**Decision requested**. If the source requires a pause and the selected scope cannot reliably preserve it, stop that target before writing and offer a new preview with the entry excluded. Skipping an entry leaves an existing server untouched. Ask the user to verify its state in the client. Use the transaction boundary below for other targets. This restriction would affect configurations that currently produce files.

Writing with a warning risks early startup. Automatically changing receiver preferences in each project expands authorization. We recommend keeping both alternatives out of the default path. Resuming must honor local trust and pause choices. Verify process receipts for fresh writes, existing servers, state swaps and repeated application alongside file checks.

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

The Adapter owns the destination, format, scope and native confirmation. Core uses the existing Artifact transaction. Keep receipts on the device with target, scope, relative path, server identifier and a protected digest. Preview and check leave files untouched. The failure boundary requires review. [Issue #22](https://github.com/zenHeart/ai-jue/issues/22) requests continuing independent targets and reporting each result with a nonzero overall exit. Under that option, restore both settings and receipts for the failed target. A shared file needs one transaction across all its writers. The alternative rolls back every target in the batch, including successes.

## Security and migration

Existing entries belong to the user by default. Reject escaping paths, scope mismatches, invalid configuration and literal credentials in sources. Limit diagnostics to target, scope, operation and redacted identifiers. Keep sensitive settings and receipts local. Previously overwritten entries require a trusted backup.

## Acceptance

- Exercise two synthetic servers with Codex, Claude Code, Agy and WorkBuddy. Cover empty settings, partial updates, collisions, concurrent edits, removal, rollback and a clean second apply. Record configuration and native connections separately.
- Assess Kimi, Grok Build and OpenCode individually after obtaining version-specific official references, isolated home fixtures and native readback. Report `unconfirmed` per target and evaluate skills separately.

## Open questions

Should a collision stop by default and require explicit adoption of an existing definition? Should removal require a separate confirmation during `apply`? Should failures be isolated by independent destination as requested in the issue, or should the whole batch roll back?
