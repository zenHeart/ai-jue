# Verify the skill a fresh session selected

## Find the entry {#jue-skill}

Select `jue` in a fresh session. Use `$jue` in Codex or `/jue` in Claude Code. Ask for a read-only inventory of review and the best location for this project.

In Grok Build ask it to use the `jue` skill. Run `grok inspect --json` locally to check which copy it found. Share only the result of the check.

## Check the attachment

1. Put a unique harmless marker in the [example checklist](./getting-started.md), separate from the skill instructions.
2. Open a new session in the target project, select `review` and request the first line of `references/check.md`. Leave the answer out of the request.
3. Compare both the loaded path and the returned line. Resolve project and personal duplicates before editing.

File consistency, native discovery and attachment readback are separate results. See the [plugin catalog](../ecosystem/plugins.md) for target coverage.
