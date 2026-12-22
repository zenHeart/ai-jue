# Jue 3.1.8 and base preset 3.1.8

New project configurations omit empty agent and MCP sections. This protects local Claude Code subagents and MCP files added after initialization when no source declares those sections. For existing projects, check the preview and remove unintended empty sections from jue.config.js before applying.

- ai-jue@v3.1.8
- jue-preset-base@v3.1.8
