# Find a verifiable procedure

1. Inventory with `jue inspect --assets`. For requested history mining use `jue inspect --assets --sessions`. Use local aggregates only. Project requests win, followed by home requests when none match. Treat `partial` as limited coverage. If evidence is missing ask for a demonstration.
2. Rank by recurrence, steps saved and verifiability. Leave one-offs, unverified actions, credentials and third-party information in place. Compare triggers, actions and attachments. Inspect same-name matches, extend similar skills first and show conflicts for a decision.
3. For an entire project preview `jue init --from claude --dry-run --yes` with the actual source. Compare instructions, rules, commands, subagents, hooks and MCP alongside skills. Compare the body and metadata of rules, commands and subagents. Check the Claude rule scope in `paths` against the captured `globs`. Preserve both versions on a conflict. For a single skill follow the narrower path below.

4. For existing skills use `jue init --from claude --skill review --dry-run` with the actual source and name. Add `--scope user` to read a personal skill and `--destination user` to save a personal source. Review paths and attachments before removing `--dry-run` with consent.
5. Repeated topics are leads. Verify actual steps from the current interaction and project. Extract inputs, triggers, actions, stop conditions and a reproducible check. Show the sanitized draft and evidence first. With approval write one source under `destination` at `<name>/SKILL.md` with frontmatter `name` and a trigger-oriented `description`. Include reviewed relative attachments only. Never copy history, identities, private paths or secrets.
6. Use `reuse.en.md` to verify the result before sharing.
