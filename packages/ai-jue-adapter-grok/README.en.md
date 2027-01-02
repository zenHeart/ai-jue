# ai-jue-adapter-grok

[简体中文](README.md) · English

Maps Canonical skills to Grok Build's native skill directories through the public ai-jue Extension protocol and supports reading them back.

- Project skills: `.agents/skills/`.
- User skills: `~/.agents/skills/`.
- Skill bodies and attachments travel together. Reading a shared directory does not grant update, takeover or deletion authority.
- Originals in `.grok/skills/` are available for read-only inventory and remain unchanged.

The Adapter contract covers skill files. Rules, commands, subagents, hooks and MCP are outside its current support. Use `jue apply --dry-run` to preview target changes and `jue apply --check` to check file differences. Passing file contracts does not establish that Grok loaded a skill in a new session; native invocation requires separate confirmation.
