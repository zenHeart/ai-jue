# Update assets, resolve conflicts and roll back

Ask `/jue` (Codex `$jue`) “Find the source of review, compare edits and show me what the update would change.” Keep a copy of local edits. After resolving conflicts, check the attachment in a new session.

## Edit the right source

| Change | Edit |
| --- | --- |
| Team rule, subagent, hook or MCP | Change the [preset source](./creating-a-preset.md), update the dependency and [compare each target](./local-preset-development.md) before applying again |
| Directly converted Claude Code skill | `.claude/skills/`, then use `apply --from claude` again |
| Captured project checklist | `.agents/skills/review/references/check.md` |
| Shared team checklist | [Local preset](./local-preset-development.md) or a published preset upgrade with the dependency lock |
| Personal skill on several devices | [Compare and publish a personal revision](./cross-device-sync.md) |

<details><summary>Manual update and diagnostics</summary>

## Preview, then apply

Run these in a configured project. Review paths and deletions before applying. Updating the team attachment should leave the project checklist intact.

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

- For a skill supplied by several presets, check the resulting body and each attachment against [merge order](./configuration-guide.md).
- For edits in a generated file, save the diff and merge what you want into the source. Preview again to confirm the conflict is resolved.
- To roll back, restore the last reviewed source, configuration and lockfiles, reinstall from the lock, preview and apply.
- For `--check` exit 3, review pending changes and conflicts. For exit 4, check authorization. See [CLI exit codes](../reference/cli/).

## Files match but the skill is missing

Check the workspace, user scope and same-name copies in a [fresh Agent session](./agent-quickstarts.md). To diagnose adapter resolution and pending changes, run the following.

```bash
npx jue inspect --extension ai-jue-adapter-codex --diagnostics
```

</details>
