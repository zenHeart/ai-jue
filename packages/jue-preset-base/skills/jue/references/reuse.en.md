# Adapt only the selected skills

1. Use the `jue inspect --assets` inventory. Follow explicit requests first, then suggest a target from the active Agent and scope. If `compatibility` identifies other Agents and targets are open, ask once whether to include them. Confirm home writes separately.
2. Use `extract.en.md` for capture. For composition, check `presets` order in `jue.config.js`, project body overrides and inherited attachments. Load configuration only from trusted directories. Before a full apply, check whether the source or preset declares empty sections. If the preview removes local subagents or replaces commands, stop and confirm the intended scope.
3. Run `jue apply --skill review --adapter codex --dry-run` per target with actual names. For a personal source add `--config "$HOME"`. Add `--scope user` for personal installation. Preserve both sides on conflict and compare them. Never bypass conflicts with a whole-directory apply.
4. After approval remove `--dry-run` to write, then verify with `--check`. Ask a fresh session to invoke the skill and return a harmless attachment marker. Verify the loaded path and flag missing readback.
