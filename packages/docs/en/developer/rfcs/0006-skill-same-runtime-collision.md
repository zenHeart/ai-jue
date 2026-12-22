# RFC-0006: Same-runtime Skill collision planning

> Status: Proposed
> Tracking: [Issue #31](https://github.com/zenHeart/ai-jue/issues/31),
> [Issue #30](https://github.com/zenHeart/ai-jue/issues/30),
> [RFC-0010](0010-shared-assets-and-runtime.md)

## Context

A developer shares a project review Skill with the team and also keeps a
personal copy. If both appear in a single picker, which checklist will the
Agent read? Two clients sharing one file pose a separate question about write
ownership.

In Jue 3.1.4, `metadata.skillRoots` describes Adapter destinations.
`planSkillReceipts` checks managed bundles, including attachments.
Personal sync gives Grok and Codex one transaction key for their shared
file. These checks establish ownership of a write. Determining what one
runtime will list also requires evidence for that runtime and version.

## Goals

1. Adapters supply verified discovery-root and precedence evidence.
2. Core plans same-runtime collisions before writing, preserving scope coverage
   and blocking conflicting writes.
3. Reuse Capability, Adapter, ArtifactChange, and dry-run / check.

## Non-goals

- A seventh public concept.
- Forcing every Agent to share one physical directory.
- Treating copies for different runtimes as duplicates.
- Deleting user or third-party Skills merely because the name matches.
- Inventing Antigravity precedence before #30.

## Alternatives

1. **Adapter discovery evidence plus Core planning** (proposed direction):
   roots and precedence stay Adapter methods; Core compares identity,
   authorization, and hashes, then emits ArtifactChange.
2. A public “Discovery Root” concept: the six concepts already express this.
3. Per-Adapter dedup only: same-runtime cross-root rules would fork.

## Decision

We recommend alternative 1. If the public Extension API needs a
discovery-root field, this RFC must reach Accepted first. The current status
is Proposed and is not an implementation contract.

### What is lost by removing a copy?

On 2026-12-22 we placed identical `jue-preset-base@3.1.4` bundles in the user and project skill directories for each client on macOS. We opened a fresh process at the repository root, in a subdirectory and in a separate empty repository. We then moved only the test user's copies out of discovery and repeated the checks.

| Native inventory | Both copies in the first repository | Project copy alone in that repository | Separate repository before → after |
| --- | --- | --- | --- |
| Codex 0.179.0 `skills/list` | 2 enabled | 1 enabled | 1 → 0 |
| Claude Code 2.1.353 `initialize` | 1 | 1 | 1 → 0 |
| Grok 1.0.116 `inspect --json` | 1 user entry | 0 | 1 → 0 |

The root and subdirectory agreed. Grok reported `projectTrusted: false` in the first repository. These are inventory counts. Selection during a model request and Antigravity desktop precedence remain unconfirmed.

## Contract

Plan against the proposed final files before the first write.

1. Group writes by authorized root and relative destination. Coalesce identical
   writes to one physical file. Divergent writes to that file block the batch,
   even across clients. Preserve scope boundaries and reject escaping links.
2. Within one verified runtime and namespace, group by normalized frontmatter
   `name`. Compare the complete bundle separately, including `SKILL.md`, sorted
   relative paths and file bytes under nested attachments. A changed checklist
   must be detected even when the prompt matches.
3. Preserve cross-project access and independent team installs even for identical
   bundles. Project changes cannot remove a user copy. A personal copy cannot
   replace a team deliverable. Within a single authorized scope, verify discovery
   and precedence for every client sharing the file. Under
   [RFC-0010](0010-shared-assets-and-runtime.md), verify the ownership receipt,
   complete baseline and current contents. Require a preview and explicit authorization
   for this operation before retiring a redundant managed copy.
   Preserve a locally modified copy and fail before writing. Without verified precedence, report `unconfirmed` and skip cleanup.
4. Preserve unmanaged copies without claiming ownership. If an identical copy
   in the requested scope already satisfies the request, show its scope and skip the redundant write.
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
- Verify user access from a second empty repository and team delivery in a fresh
  home without personal copies. Preserve both copies and report any predicted loss.
- Consolidate eligible duplicates only within one authorized scope. Conflicts fail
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
