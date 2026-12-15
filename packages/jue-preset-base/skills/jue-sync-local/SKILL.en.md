---
name: jue-sync-local
description: Reuse skills across project and user scopes, compose local and npm presets, and adapt skills with attachments to Codex and Claude Code.
---

# Adapt only the selected skills

1. Use the `jue inspect --assets` inventory. Follow explicit requests first, then suggest a target from the active Agent and scope. If `compatibility` identifies other Agents and targets are open, ask once whether to include them. Confirm home writes separately.
2. Use `jue-extract` for capture. For composition, check `presets` order in `ai.config.js`, project body overrides and inherited attachments. Load configuration only from trusted directories.
3. Run `jue apply --skill review --adapter codex --dry-run` per target with actual names. For a personal source add `--config "~/.ai-jue"` after expanding the tilde to an absolute path. Add `--scope user` for personal installation. Preserve both sides on conflict and compare them. Never bypass conflicts with a whole-directory apply.
4. After approval remove `--dry-run` to write, then verify with `--check`. Ask a fresh session to invoke the skill and return a harmless attachment marker. Verify the loaded path and flag missing readback.
