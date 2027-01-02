# RFC-0016 · Handling the old copy after a skill rename

> Status: Proposed
>
> Related to [Issue #30](https://github.com/zenHeart/ai-jue/issues/30), [Issue #31](https://github.com/zenHeart/ai-jue/issues/31) and [RFC-0010](0010-shared-assets-and-runtime.md).

## Context

After renaming `review` to `review-change`, users expect only the new menu entry. Yet the same input could be a selection of just the skills to update today. A missing name leaves the user's intent ambiguous.

On 2026-12-22, we used `ai-jue@3.1.7` to apply the old name, the new name and an empty selection in isolated project and user directories. Antigravity, Codex and Claude kept both names. The final `--check` passed. Codex discovered both in the `.agents/skills/` directory written by Antigravity. Agy CLI 1.6.1 validated the reused plugin directory and listed both names after installation.

`selected-skills.ts` visits the current selection. The path, source and file digests in `ownership.ts` cannot establish consent from every consumer. Restoring the directory subtraction in [RFC-0005](0005-directory-per-item-prune.md) could delete originals in shared roots. The decision belongs in shared selection and authorization.

## Goals and non-goals

Let users preview, approve and recover one old copy. Reuse `jue apply`, Adapter mappings and Artifact changes. Avoid inferring a rename from similarity. Cross-root collisions and single-skill installation have separate proposals in [PR #71](https://github.com/zenHeart/ai-jue/pull/71) and [PR #87](https://github.com/zenHeart/ai-jue/pull/87).

## Alternatives

1. Report only. Users retain control and handle baselines and recovery themselves.
2. Report and allow explicit removal of one recoverable copy. This requires checking every consumer, file and recovery condition.
3. Remove names omitted from the current input. Partial updates and shared roots risk data loss.

## Decision pending review

Start with option 1. Option 2 needs separate approval of the interaction and authorization scope. The following contract is a proposal.

## Proposed contract

- Preserve by default. Report candidates when the complete source is verifiable. A partial selection, empty set, unreachable source or `--sync` grants no permission to delete. Build plugins in a fresh empty directory and verify the exact skill set.
- Preview scope, source, Adapter, physical destination, per-file changes and affected consumers. Bind authorization to one operation, old path and complete baseline. Include every consumer of a shared path. An unknown consumer blocks removal.
- `--dry-run` only displays the plan. For this removal, `--check` returns 3 only for a pending authorized change. Revalidate the same plan immediately before execution. Write and verify the new copy before moving the old one, then update local records. For removal alone, skip creating a new copy.
- Reuse the existing source and file records. Verify the main file, every attachment and any extra entries. Removing attachments also requires itemized consent. Report only when older records lack evidence.

## Security and recovery

Reject escaping links, path substitution, uncertain ownership, concurrent edits and unexpected files. Keep recovery copies locally outside discovery and sync roots. Verify the backup before writing. Restore files and local records on failure. If the restoration path has changed again, preserve both copies, report their locations and stop. Log only necessary relative paths and status.

## Compatibility and migration

Existing configurations keep omitted entries. Older records confer no deletion rights. Repeating a completed operation should produce zero changes. Keep the existing commands.

## Acceptance

Cover project and user scope, shared paths, multiple sources, empty and partial selections, nested attachments, extra files, links, races, rollback and repeat runs. Without authorization, preserve originals byte for byte. With authorization, verify exact inventories, invocation and the old name after recovery. Check CLI and desktop separately and retest user skills in an independent project.

## Open questions

Should Jue only report or also support explicit one-time removal? How can it establish all consumers of a shared directory? Who keeps recovery copies and determines expiry? Should an unconfirmed inventory always preserve the old copy?
