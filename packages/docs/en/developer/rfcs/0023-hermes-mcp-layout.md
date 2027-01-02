# RFC-0023 · Migrating Hermes MCP servers

> Proposed · [Adapter tracking issue](https://github.com/zenHeart/ai-jue/issues/44) · [Shared assets and local runtime state](0010-shared-assets-and-runtime.md)

## Decision requested

An upgrade could cause a command previously stored only as data to start during tool discovery. Separate native output from adoption of existing definitions. Should new services require explicit target selection and old entries require individual review? For projects with automated apply, we recommend a breaking release for the new write contract.

## Reproduction

On 2026-12-23 we ran ai-jue 3.1.22 with ai-jue-adapter-hermes 3.1.1 in isolated macOS directories. In both project and user scope we tested empty settings, another server and a same-name server. We compared synthetic output with the [Hermes 1.0.8 loader](https://github.com/NousResearch/hermes-agent/blob/a6a705983d77be85fa50121eb5f7768f4f6c321d/tools/mcp/transport.py#L1503-L1526). We ran neither Hermes nor a service.

| Input | Jue check after applying | Lookup using the [Hermes configuration key](https://hermesagent.com/docs/user-guide/features/mcp) |
| --- | --- | --- |
| Empty | Exit 0 | New service absent |
| Another server | Exit 0 | Only the original server present |
| Same name | Exit 0 | Old command still selected |

The Adapter nests the public `mcp.servers` field in YAML. The client reads the top-level `mcp_servers` key. An Adapter round trip alone misses the discrepancy.

## Proposed contract

- Keep YAML handling in the Hermes Adapter and reuse public `mcp.servers` and Core preview, check and atomic writes. Resolve the target file and strip Jue scope metadata. Check the profile directory the client selected separately for project output.
- Read native definitions from the top-level table. Flag older entries for review and preserve both tables. Stop the target before writing on a same-name older entry, a different native definition, malformed tables or a pause the target cannot preserve. Never default a paused service to active.
- Keep identical native entries byte-stable. Add selected servers only and preserve unrelated settings. Preview and check compare settings without exposing arguments or environment values. Authorize discovery and calls separately.
- For duplicate names, back up and compare commands, endpoints, environment references and activation choices. After the user selects a source, migrate in an isolated copy and preview before replacing. Bulk copying could activate unreviewed commands. Writing both layouts leaves independently editable definitions.

## Acceptance and rollback

Repeat all six cases. Add identical entries, both tables together, paused servers, malformed input and concurrent edits. Verify zero writes on preview or failure, stable reapplication and preservation of unrelated entries. In an isolated Hermes 1.0.8 instance, confirm native reads first. With separate approval, start a local fixture and compare process and tool receipts. Paused entries must have no startup events. Check each older version that needs continued support separately.

Stop new connections, retain a copy of the current state and check for concurrent changes before restoring the trusted backup and lockfile. Downgrading the Adapter alone leaves executable definitions in the native table.
