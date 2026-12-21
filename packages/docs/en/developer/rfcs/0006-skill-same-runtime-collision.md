# RFC-0006: Same-runtime Skill collision planning

> Status: Proposed
> Tracking: [Issue #31](https://github.com/zenHeart/ai-jue/issues/31),
> [Issue #30](https://github.com/zenHeart/ai-jue/issues/30),
> [RFC-0005](0005-directory-per-item-prune.md)

## Context

A developer shares a project review Skill with the team and also keeps a
personal copy. If both appear in a single picker, which checklist will the
Agent read? Two clients sharing one file pose a separate question about write
ownership.

In Jue 3.1.2, `metadata.skillRoots` describes Adapter destinations.
`planSkillReceipts` checks managed bundles, including attachments.
Personal sync gives Grok and Codex one transaction key for their shared
file. These checks establish ownership of a write. Determining what one
runtime will list also requires evidence for that runtime and version.

## Goals

1. Adapters supply verified discovery-root and precedence evidence.
2. Core plans same-runtime collisions before write: identical content converges
   to one place, divergent content fails.
3. Reuse Capability, Adapter, ArtifactChange, and dry-run / check.

## Non-goals

- A seventh public concept.
- Forcing every Agent to share one physical directory.
- Treating copies for different runtimes as duplicates.
- Deleting user or third-party Skills merely because the name matches.
- Inventing Antigravity precedence before #30.

## Alternatives

1. **Adapter discovery evidence plus Core planning** (accepted direction):
   roots and precedence stay Adapter methods; Core compares identity,
   authorization, and hashes, then emits ArtifactChange.
2. A public “Discovery Root” concept: the six concepts already express this.
3. Per-Adapter dedup only: same-runtime cross-root rules would fork.

## Decision

Accept alternative 1 as the direction. If the public Extension API needs a
discovery-root field, this RFC must reach Accepted first. The current status
is Proposed and is not an implementation contract.

Verified facts (2026-08-27):

- Codex scans `.agents/skills` from CWD through repository ancestors and the
  user `.agents/skills` root.
- Claude Code keeps documented project, personal, and Plugin-namespace
  precedence.
- Antigravity workspace and user same-name rules remain unverified; implementation
  follows #30.

## Contract

Plan against the proposed final files before the first write.

1. Group writes by authorized root and relative destination. Coalesce identical
   writes to one physical file. Divergent writes to that file block the batch,
   even across clients. Preserve scope boundaries and reject escaping links.
2. Within one verified runtime and namespace, group by normalized frontmatter
   `name`. Compare the complete bundle separately, including `SKILL.md`, sorted
   relative paths and file bytes under nested attachments. A changed checklist
   must be detected even when the prompt matches.
3. For identical managed bundles choose a single destination only when precedence
   is verified. An existing extra managed copy can retire through
   [RFC-0005](0005-directory-per-item-prune.md) only after its ownership receipt
   and current contents match. Preserve a locally modified copy and fail before
   writing. Without verified precedence, report `unconfirmed` and skip cleanup.
4. Preserve unmanaged copies without claiming ownership. If an identical copy
   already satisfies the request, show its scope and skip the redundant write.
   Report remaining duplicates explicitly. Conflicting contents block the batch.
5. Use the same plan for `--dry-run`, `--check` and apply. The first two leave
   files and receipts untouched. Recheck inputs before committing files and
   receipts together. On failure restore both.

## Security

Diagnostics include redacted paths, normalized names, and counts. Skill bodies,
credential-shaped values, and local absolute user paths stay out of findings,
fixtures, and issues.

## Compatibility

A single unambiguous destination keeps the existing apply behavior. Any discovery-root field on the Extension API is
documented after Accepted.

## Acceptance

- Two clients target the same file. Identical bytes yield one write. A difference
  only in `references/nested/check.md` leaves all targets and receipts untouched.
- A local edit between preview and apply survives. Failure during retirement restores
  all original files and receipts. A second apply is clean after a successful run.
- A neutral fixture shows one Skill visible from two roots of the same runtime.
- Identical managed duplicates plan one destination; content conflicts fail
  before ArtifactChange execution.
- Unmanaged, target-owned, built-in, and namespaced Plugin Skills are neither
  deleted nor silently overwritten.
- Codex covers CWD, repository ancestors, and user `.agents/skills`.
- Claude covers documented precedence and Plugin namespacing.
- Antigravity coverage lands after #30.
- Chinese and English Architecture, Extension API, Adapter matrix, and
  implementation status record the verification date.

## Open questions

1. Should the Adapter return verified runtime roots dynamically for the current
   scope, keeping `skillRoots` as the write layout? The proposed default is to
   consult only authorized locations and keep unknown roots unconfirmed.
2. Should retirement require explicit confirmation after a preview even for
   identical managed copies? The proposal requires confirmation and a recovery path.
3. Evaluate Agy CLI and desktop separately under [Issue #30](https://github.com/zenHeart/ai-jue/issues/30).
   Plugin validation alone leaves menu precedence unconfirmed.
