# RFC-0011 · Exchange personal skills through a shared folder

> [!WARNING]
> Proposed · [Issue #50](https://github.com/zenHeart/ai-jue/issues/50) · Pending maintainer review. For current usage see [Git sync](../../guide/cross-device-sync.md).

## Context

A developer turns a review into a skill at work and wants to use it with another Agent at home. Both computers already share a folder, yet setup requires a Git repository. A more serious problem arises if the skill arrives before its attachments. A new session might read yesterday’s checklist.

[Shared assets and runtime state](0010-shared-assets-and-runtime.md) sets the transfer boundary. In `packages/ai-jue/src/personal-sync/index.ts`, `incoming`, `assertTrusted`, `checkout` and `publish` depend on Git revisions and diffs. The existing `receive` function compares local, incoming and last accepted content per asset. Both paths should share that decision.

## Goals and non-goals

Exchange selected skills and attachments in both directions without Git. Support manual publishing, comparison and undo. Start with an existing user-selected folder. Cloud sign-in, network pairing, SSH host management, background services and unattended trust policies require separate decisions.

## Alternatives

| Option | User effort | Integrity and recovery |
| --- | --- | --- |
| Keep Git | Requires Git and current authorization | Existing history and regression baseline |
| Share live skill folders | Little setup | Agents may read partial files and deletions propagate |
| Exchange immutable revisions separately | Select a folder and verify the first exchange | Verify locally before switching and retain the last good revision |

## Proposed decision

Test the third option manually in both directions. Keep binding in `init`, comparison in `inspect` and execution in `apply`. Transport provides complete comparable revisions and publication results. Selection, authorization, conflict handling, projection and recovery stay shared. Retain the Canonical DSL and Adapter interfaces. Derive internal function boundaries from tests across both paths.

## Contract

1. A previews selected skills, relative paths, attachments, byte counts and recipients. Accept regular files only. Freeze a local copy. Derive revision identity from sorted paths, byte lengths, digests and parent identity. The transfer index carries only transport information, separate from project configuration.
2. Each publication uses its own revision directory. Write data first and the complete index last. B copies into local staging, verifies every entry and uses only that copy. Early indexes, placeholders, missing files or mismatched digests leave the last good version in place. Offer a retry.
3. B previews the full change and approves a specific revision. Verify the sender’s revision identity through an independent trusted channel on first use. Changes after preview require fresh review. Identical content produces zero writes. Compare same-name changes against the common baseline. Suggest reuse for identical content under different names. Preserve both sides of conflicts and allow unrelated items to proceed.
4. B explicitly publishes a checklist edit based on the accepted revision. A receives it through the same path. Keep local state for older versions. Present concurrent successors for a decision regardless of timestamps. Retain local copies when remote revisions disappear.
5. The device lock and recovery transaction cover writes, baseline updates and interrupted retries. Disconnect stops reads. Undo restores managed assets only if they have no subsequent edits. Each recipient controls copies already received.

## Security

Folder write access alone proves no authorship. Digests check bytes. Verify origin and explicitly approve each new revision. Review changed scripts, permissions and dependencies separately. Reject links, escaping paths, case or normalization collisions, duplicate entries and oversized payloads. Keep shared storage separate from live roots and runtime state. Credentials, conversations, private overrides and receipts stay local. Previews run no scripts or installs.

## Compatibility and migration

Keep Git bindings. Pause receives before switching. Export the selected scope, compare both sides and establish a new baseline. Rebuild in staging before switching the binding. On failure keep the old binding and local edits. Confirm scheduling before resuming. Removing history requires separate permission.

## Acceptance

- Run the Git baseline and a shared folder without Git on two real devices. Promote a synthetic review skill from project A, receive on B, capture it in a new project and return an edit to A. Fresh sessions must read an attachment marker absent from the prompt.
- Exercise both paths with repeated receives, renamed duplicates, local edits, concurrent writes, offline retry, reordering, incomplete attachments, tampering, revoked access, disconnect, undo and interrupted recovery. Verify unchanged digests for unselected skills and private device files.
- Record transfer, local writes, native discovery and invocation separately. Update bilingual usage guides after both devices pass readback.

## Open questions

1. Is explicit review on every receive acceptable in exchange for avoiding another account?
2. Should concurrent branches require explicit selection or saving both until automatic merging is reviewed?
3. Should iCloud Drive, Google Drive, LAN and SSH each wait for the two-device test?
