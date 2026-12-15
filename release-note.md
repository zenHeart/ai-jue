# Jue 3.0.0

Breaking change. Back up original assets and local edits, stop existing schedules, and use a fresh runtime before following the 3.0 setup guide.

Maintain original skills in .agents/skills, root instructions in AGENTS.md and ordered presets in jue.config.js. Rebuild from Git and npm with package-lock.json. Back up legacy .ai and .jue assets, ai.config.* and ai-jue.lock separately. Recreate the configuration and bindings explicitly. Use the jue skill in Claude Code, Codex and Grok Build. Grok Build and Codex share .agents/skills. Remove the retired Cursor extension from your configuration before upgrading. Move top-level prompts into named capabilities and use commandWindows for Windows hooks.

- ai-jue-core@v3.0.0
- ai-jue@v3.0.0
- ai-jue-adapter-claude@v3.0.0
- ai-jue-adapter-codex@v3.0.0
- ai-jue-adapter-antigravity@v3.0.0
- ai-jue-adapter-openclaw@v3.0.0
- ai-jue-adapter-hermes@v3.0.0
- jue-preset-base@v3.0.0
