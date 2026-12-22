# Keep projected rules and subagents in sync with their preset

Jue records a local baseline for newly generated rules and subagents under .agents. Updates now reach Antigravity projects without treating generated files as originals. Preserve older files without a baseline and compare them before migration. The bilingual team preset example covers project instructions and all six built-in capabilities.

Project rules and subagents can still be edited after conversion in place. The Antigravity Adapter keeps rule metadata in a stable order and uses MCP URL and command fields for transport selection. Build plugins in a fresh directory to avoid retaining old fields.

- ai-jue-adapter-antigravity@v3.1.3
- ai-jue@v3.1.12
- jue-preset-base@v3.1.12
