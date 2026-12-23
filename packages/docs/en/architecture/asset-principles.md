# Asset management principles

A user wants another Agent to run a proven check and wants to keep that check on a new machine. Three questions guide the design. Which copy should the user edit? What can a new machine rebuild from? What happens to files already on that machine?

This page applies the [architecture principles](./principles.md) to asset ownership and updates. [RFC-0010](../developer/rfcs/0010-shared-assets-and-runtime.md) covers paths, configuration and upgrades. See [implementation status](../developer/implementation-status.md) and the [guide](../guide/index.md) for shipped behavior.

## From first use to ongoing maintenance

Consider a `review` skill with an attached checklist. For a trial in another Agent, read and adapt the original skill directly. For long-term team use, compare the bodies and attachments, confirm which copy the team will maintain and share that source. On a new machine, rebuild from the same source and read the checklist in a fresh session.

| User goal | Design constraint | Review evidence |
| --- | --- | --- |
| Discover | List names, locations and scope first. Read content on demand. | Inventory accesses only necessary metadata. History analysis requires consent. |
| Capture | Each asset has an identifiable source. Manage attachments with the body. | The user knows where to edit and can read original work after uninstalling Jue. |
| Compose | Presets, directories and inline fields share the Canonical DSL. | The result explains which source supplied the body and which preserved the checklist. |
| Adapt | Reuse assets the target can read directly. The Adapter handles differences. | Source bytes stay intact and private fields stay with their target. |
| Distribute | Authorize project sharing and personal sync separately. | A second machine receives only selected assets and keeps its own local settings. |
| Update | Check management authority and local edits per asset. | Name matches, equal content and permission to write each have separate evidence. |

## Reuse existing infrastructure first

Use this table to identify which part of an asset workflow Jue needs to implement.

| Need | Prefer | Jue owns |
| --- | --- | --- |
| Skills, instructions and tool connections | Agent Skills, AGENTS.md, MCP and native Agent entry points | Discovery, portability decisions, adaptation and confirmation |
| Dependencies and versions | Project package manager, dependency locks, Git commits and integrity checks | Composition, explanations of effective values and rebuild requirements |
| Sharing and background receive | Project repository, authorized remote, existing authentication and OS schedulers | Scope selection, comparisons, preservation of edits and recovery |

## Shared directories and write authority

**Evaluate discovery, reuse, modification and deletion separately.** Discovery can span several Agents. User selection, scope and verifiable ownership determine the write boundary. Equal content is sufficient to skip a write. Future updates require separate authorization, and deletion also requires verified ownership and unchanged content.

Process configuration overrides in declared order. Compare same-name skills from independent sources by body, metadata and all attachments. For cross-device updates, also compare the last successfully applied baseline. When state is missing, preserve existing files and allow missing outputs to be rebuilt from verified sources.

## Evidence of completion

1. Preview affected paths, sources, permissions and conflicts.
2. Recheck the files before writing, support recovery after failure and converge to zero changes on repeat runs.
3. Rebuild from the same sources in an isolated environment. Check originals, attachments and unrelated assets.
4. Report file writes, native discovery and fresh-session invocation separately. Verify reuse by reading back an attachment whose contents were withheld from the prompt. Mark each stage without sufficient evidence as unconfirmed.

## Product scope

Jue focuses on discovering, capturing, composing and distributing assets. Keep the existing architecture focused on these operations. Preserve user and third-party content in any language and treat dots as part of each ID. Official assets ship as one English source per asset. Handle language selection, translation and preprocessing externally. Keep site localization independent and add no language extension points.
