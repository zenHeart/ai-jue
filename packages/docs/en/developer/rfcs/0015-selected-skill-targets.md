# RFC-0015 · Selecting a target for a single skill

Status is **Proposed**, pending review. Related issues cover [Antigravity user skills](https://github.com/zenHeart/ai-jue/issues/30) and [third-party extensions](https://github.com/zenHeart/ai-jue/issues/44).

## Context

A team preset has ten skills and an MCP configuration. I want just `review` and its attachments in my personal Antigravity profile. My servers, other skills and project must stay intact. Applying the entire preset would expand the change. Today I can create a separate source with only that skill and its target extension, then preview the files under the [scope contract](0003-apply-scope-target-root.md).

On 2026-12-22 the test used CLI and base preset 3.1.6, Core 3.1.4 and Antigravity Adapter 3.1.0 in an empty Git project with an isolated user home and this configuration.

```js
module.exports = {
  extensions: ["ai-jue-adapter-antigravity"],
  skills: { review: { name: "review", description: "Review a change.", prompt: "Review." } }
}
```

Run `jue apply --adapter antigravity --scope user --dry-run` in that directory, adding each option below separately. Repeat with `project` in place of `user`.

| Additional option | Current result in both scopes | Proposed result |
| --- | --- | --- |
| None | Exit 0, preview review | Same |
| `--skill review` | Exit 1, personal sync target restriction | Preview only review and its attachments |
| `--base-skills` | Exit 1, same message | Preview only the starter skills when both the preset and the authorized target resolve |

In `packages/ai-jue/src/commands/apply.ts`, the call to `targetName` from `personal-sync/skills.ts` fails before the Adapter plans writes. This reproduction uses no sync binding.

## Goals and scope

Install one selected skill or the starter skills for one target. Follow the [shared assets and local state contract](0010-shared-assets-and-runtime.md). Keep personal sync, capture, scheduled tasks and installer support unchanged. Verify desktop discovery separately.

## Alternatives and proposed decision

1. Keep current support, explain the installation restriction and show a minimal source. This still requires users to maintain another source.
2. Maintain a separate list of target names for installation. Every new Adapter would require a CLI change.
3. **Use the existing Adapter declaration and proposed writes.** Reuse Extension loading, `metadata.skillRoots`, `planSkillReceipts`, Core transactions and the current commands. Implementation requires approval.

## Contract and safety

1. For `--skill`, resolve names and aliases only through installed, enabled Adapters authorized for the source. For `--base-skills`, use the base preset and trusted targets resolvable from the current runtime. Ignore project configuration in the working directory. Identify missing packages and stop. Forbid automatic downloads, execution of unknown extensions and new sync bindings.
2. Require support for the requested scope, skills, a directory-based default Artifact and a flat skill root for that scope. Explain missing declarations, categorized layouts or unproven lossless conversion before writing. Keep a single projection for Codex and Grok. Require one explicit choice for distinct Adapters even if they share a path.
3. Include the complete attachment set for selected skills. Every change must be fully managed by the Adapter within the selected directories and scope. Reject escapes, extra settings, duplicate paths, unauthorized deletion, unknown attachments and local conflicts. Preserve ownership of identical third-party files. Commit files and local receipts together and roll back both on failure.
4. Keep preview and check read-only. Report `unconfirmed` when files match but runtime evidence is missing. Record discovery, invocation and attachment read-back separately. Preserve the targets, conflict keys and scheduler permissions of `--sync`.

## Compatibility and recovery

Some requests that previously failed could now write files. Require preview review first and preserve existing authorization and conflict checks. To roll back, restore the selection restriction and keep installed files, ownership records and local edits. Compare backups before restoring originals.

## Acceptance

- Test the controls above, a preset with other skills and MCP, and a synthetic third-party Adapter in an empty project and an isolated home. Check the write list, a clean second apply, exact attachment bytes and unchanged unrelated files.
- Make the third-party target return an unrelated setting. Test path escapes, local edits and a failed commit. Verify unchanged files and receipts in every failure case. A project configuration that throws must remain unevaluated during starter installation. A missing dependency must trigger zero installations.
- Recheck Codex, Claude and Grok. Confirm that installation cannot enable `--sync` for a new target. Record Windows, macOS and Linux separately. Reload Antigravity desktop, select the user skill in another project, invoke it and recover a synthetic attachment marker withheld from the prompt.

## Open questions

Should both selectors expand together? Start with explicitly configured `--skill` targets and expand `--base-skills` once targets resolve safely outside the working directory. Should trusted third-party targets qualify? Use the same contract tests and target authorization.
