# Preserve shared instructions when converting between Agents

Jue reuses a shared AGENTS.md in place. Converting an OpenClaw project to Codex keeps the original instructions intact. When Codex needs to fold an Agy rule back into the source file, Jue stops before writing any target, including when the file would be created for the first time.

Capturing handwritten project instructions from Codex, Agy or OpenClaw preserves the original file, including its final newline. Matching Agy rules and subagents can stay in place despite Markdown formatting differences. Review differences in metadata, attachments and managed blocks separately.

Preview with `jue apply --from antigravity --adapter codex --dry-run`. For separate rule sets, apply a team preset in another project. If earlier runs left duplicate text, compare it with a known good backup before editing. The update leaves existing text intact.

- ai-jue@v3.1.18
- jue-preset-base@v3.1.18
