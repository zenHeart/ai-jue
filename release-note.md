# Preserve Agy MCP settings during transport changes

The Antigravity Adapter now checks the resulting server entry before writing project, user or plugin files. If a selected server combines a URL with command, args or env, preview and apply stop and identify the server. The check also detects a mixed entry left by an earlier run.

Back up mcp_config.json and compare the source and destination. Use distinct names to keep both transports. Review the fields before retrying and validate the generated plugin with Agy.

- ai-jue-adapter-antigravity@v3.1.4
