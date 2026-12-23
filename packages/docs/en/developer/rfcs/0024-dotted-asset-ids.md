# RFC-0024 · Capturing independent assets with dots in their names

> Proposed · [Bidirectional adaptation](https://github.com/zenHeart/ai-jue/issues/44) · [Preset file layout](../../reference/preset-manifest.md)

## Background and reproduction

A team needs both `method.md` and `method.v2.md`. The source Adapter returns two rule IDs. After flat-file capture, the project loader sees a base file and treats the last component as a language suffix. A clean check can leave the team with one rule.

On 2026-12-23 we tested ai-jue and jue-preset-base 3.1.25, Claude Adapter 3.1.4 and WorkBuddy Adapter 3.1.0 in isolated macOS projects. With English selected, create two files with distinct body markers in each of `.claude/rules/`, `.claude/commands/` and `.claude/agents/`. Use a fresh project for each case.

- Run `jue apply --from claude --adapter workbuddy` directly.
- Run `jue init --from claude --adapter workbuddy --yes`, then `jue apply --adapter workbuddy`. Inspect the captured and target files. Repeat the last command with `--check`.

| Sibling of `method.md` | Direct | Capture then apply | Second item in a directory in a separate copy |
| --- | --- | --- | --- |
| `method.v2.md` or `method.team.md` | Both | Base only | Both |
| `method.en.md` | Both | English body under the base ID | Both |

All three asset types behaved alike. Every check returned 0. In the control project, before the first apply, place the second captured file in its own directory as `prompt.md`, for example `method.v2/prompt.md`. We compared filenames and bodies. Client menus and invocations require separate verification.

## Goal and scope

Preserve the IDs and bodies the source Adapter returns for rules, commands and subagents. Keep [authored language variants](../../reference/preset-manifest.md) selectable by locale. Skills, hooks, naming rules and new CLI options are outside this proposal.

## Options and recommendation

- Guess from a language list. An independent `method.en` and an English translation can still share a spelling.
- Stop on every ambiguous pair. This limits risk and requires manual work even in a new project.
- **Proposed** use directory mode for new captures and stop when existing files have ambiguous ownership. Please review whether the automatic choice fits the user workflow.

## Proposed contract and migration

1. Before planning writes, compare incoming IDs and existing files within each type. When flat files for two distinct IDs would form a language pair, put the suffixed ID in directory mode. Check complete IDs with multiple dots. Keep the existing layout for single unambiguous IDs.
2. Preview the IDs and paths. Reuse equivalent independent directories in place. Stop the batch for an existing translation, two definitions of one ID, a file conflict or unclear ownership in a shared native directory. Report only conflicting names and relative paths.
3. Continue to load authored presets as before. For previous captures, keep the originals and compare both IDs in a separate copy. The maintainer decides between a translation and a separate directory. Never move, overwrite, delete or follow symbolic links automatically. Restore the original configuration and files to roll back.

## Acceptance and open question

- Compare IDs, bodies, metadata and scope after direct conversion and capture followed by apply. Cover `v2`, `team`, `en`, `zh-CN`, multiple dots and both input orders. Changing one ID updates only that item. A repeat run has no changes.
- Keep locale selection working for existing bilingual presets. Test partial capture, duplicates, shared native paths and missing declarations. Preview, check and conflicts must leave files untouched.
- If two independent IDs arrive in separate captures, the recommendation is to stop and review the existing files. Should a later explicit decision allow reorganizing paths in place?
