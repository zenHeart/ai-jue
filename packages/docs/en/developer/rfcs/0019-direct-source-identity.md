# RFC-0019 · Who can update a directly converted copy?

> **Proposed** · 2026-12-22 · [Related issue](https://github.com/zenHeart/ai-jue/issues/44)

## Decision requested

After copying a `example` skill and its attachments from Claude Code to Codex, a user might type a package name for the same operation or switch to a package reading another directory. Allow updates from the same source through any equivalent name. On a provider change, keep the files in place for comparison.

## Context and reproduction

Install two fixture packages, `red-team` and `blue-team`, in an empty 3.1.13 project. Each uses the Claude Adapter ID `claude-code` and alias `claude`. Point their reads at the project's `red-team/` and `blue-team/` respectively. Give each a `.claude/skills/example/SKILL.md` containing its package name. Declare only one reader at a time alongside the Codex target in `extensions`. Start each case in a separate project.

Run `jue apply --from claude --adapter codex` to write the first red revision. Edit the red source to revision two. Preview, apply and read back `.agents/skills/example/SKILL.md`.

| Second run | Observed on 3.1.13 | Proposal |
| --- | --- | --- |
| Keep `claude` | Success, red revision two | Update |
| Use `red-team` or `claude-code` | Conflict, red revision one | Update |
| Switch the declared reader to blue and keep `claude` | Success, blue revision one | Conflict, keep red revision one |
| Edit the target locally and keep the same source | Conflict, edit preserved | Keep protecting the edit |

`commands/apply.ts` labels the source with the workspace and raw selector. `ownership.ts` compares that label and the file digests. Changing the spelling can trigger a conflict while replacing the package behind the same name can go unnoticed.

## Goals and scope

Keep the per-asset authorization and local state in [RFC-0010](0010-shared-assets-and-runtime.md). Limit the change to files and directories with existing local baselines for `apply --from`. Keep current behavior for capture, preset order, personal sync, removal and other consumers of a shared directory.

## Alternatives and proposed contract

- Comparing the spelling alone misses package replacement. The Adapter ID alone cannot distinguish providers either. Including package versions would require manual intervention on every upgrade.
- After resolution, use the existing local record to compare the workspace, actual native source directory, source scope, resolved provider and Adapter ID separately. Identify npm dependencies by configuration root, actual package name and dependency location. Identify local packages by their canonical directory. Upgrades in the same dependency location still require existing dependency checks. Distinguish Adapters within one package even when they share a directory.
- Continue checking target scope, target root, asset path and all file digests. Preview and check are read-only. For an unchanged local copy with upstream changes from the same source, check exits 3 before applying and 0 afterwards. A different or uncertain source or local edits should show relative paths and both providers, stop before writing any target and exit 1.
- On a provider change, generate into a separate copy and compare before choosing what to keep. A retry, a rename or identical text alone grants no authority to overwrite.

## Safety and migration

Keep source details local under existing integrity checks. Limit diagnostics to package names, Adapter IDs and relative paths. Today's configuration cannot prove the historical provider for records containing only the raw selector. Preserve the files and suggest rebuilding in a separate directory. Restore matching native files, local state and lockfiles together on rollback.

## Acceptance and open questions

Exercise the five cases through preview, check, apply and repeat, including attachments and local edits. Also cover two Adapters in one package, directory changes, upgrades, project and user scopes, old records and multi-target atomicity. All targets and local records must remain byte-identical on refusal.

1. Should every legacy record require a separate rebuild, or should users be able to renew authorization after a per-item comparison?
2. How can the existing read result establish the actual directory when an Adapter changes it internally? Pause updates if the evidence is insufficient.
