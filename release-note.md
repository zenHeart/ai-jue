# Reuse one named MCP service from a team preset

Jue accepts a URL or a local command when selecting a named MCP service. A missing name in an explicit server map now stops conversion before creating a package launch command. Packages with a bin and no MCP declaration keep their existing fallback.

Check your preset mcp.json, project .agents/mcp.json and inline mcp section for a servers map. Jue now reports unexpected fields there instead of silently omitting the connection. For native Claude configurations, preview capture first. Compare any previously generated entries against a backup before connecting.

- ai-jue@v3.1.17
- jue-preset-base@v3.1.17
