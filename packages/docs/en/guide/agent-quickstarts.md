# Verify the skill a fresh session selected

## Find the entry {#jue-skill}

Select `jue` in a fresh session. Use `$jue` in Codex or `/jue` in Claude Code. Ask for a read-only inventory of review and the best location for this project.

In Grok Build ask it to use the `jue` skill. Run `grok inspect --json` locally to check which copy it found. Share only the result of the check.

## When a skill appears twice or is missing {#which-copy}

If you already have a personal installation, check the project for another copy. Run this command in a project that has Jue installed locally. For a global installation, run `jue inspect --assets --adapter codex` directly. Substitute `claude` or `grok` as needed.

```bash
npx jue inspect --assets --adapter codex
```

Find the skill in `skills` and check `locations`. A result of `sameName: true` means the inventory found multiple copies with the same name. Compare the instructions and attachments, then identify the team and personal sources. Different clients may each need a copy. Keep the originals and give skills with different purposes distinct names.

On 2026-12-22 we used Jue 3.1.4 on macOS to write identical copies of `jue` to a project and a user directory.

| Client | Observation and next step |
| --- | --- |
| Codex 0.179.0 | `skills/list` listed two enabled entries. Check `.agents/skills` and `~/.agents/skills` before choosing a copy. |
| Claude Code 2.1.353 | Initialization listed one entry. Check the attachment below to identify its source. |
| Grok CLI 1.0.116 | With `projectTrusted` set to `false`, `grok inspect --json` listed only the user copy. Check `skills[].source.type` and `skills[].source.path`. Keep your existing trust settings. |

On 2026-12-25, a blank project contained `.agents/skills/jue` and four references from the npm archive of `jue-preset-base@3.2.0`. Grok CLI 1.0.116 on Windows and Linux and 1.0.117 on macOS reported `projectTrusted: false`. None listed the project copy. Check the source path even when the name matches. Grok Build 2.x interactive selection and invocation [await verification](https://github.com/zenHeart/ai-jue/issues/63).

## Check the attachment

1. Put a unique harmless marker in the [example checklist](./getting-started.md), separate from the skill instructions.
2. Open a new session in the target project, select `review` and request the first line of `references/check.md`. Leave the answer out of the request.
3. Compare both the loaded path and the returned line. Resolve project and personal duplicates before editing.

File consistency, native discovery and attachment readback are separate results. See the [plugin catalog](../ecosystem/plugins.md) for target coverage.
