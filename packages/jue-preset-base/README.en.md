# jue-preset-base

[简体中文](README.md) · English

Discover the Agent capabilities you already use, compose a [team preset](https://jue.zenheart.site/en/guide/creating-a-preset.html) and let adapters generate native files. Maintain project instructions, rules, commands, skills, subagents, hooks and MCP settings together. Teams sync changes through project and preset versions. Personal skills can also sync across devices.

Version 3.0 introduces breaking changes. Back up originals and stop any previous sync jobs before switching.

This npm preset includes the CLI and the Codex and Claude Code Adapters. The starter installs one skill. Project composition also loads the preset instructions and commands.

## Paste into Codex, Claude Code or Grok Build

```text
Install Jue and the jue skill for my user account and the current Agent. Identify the OS and whether this is Codex, Claude Code or Grok Build. Inspect the installer. Proceed only if both it and npm provide 3.1.25.
On macOS or Linux use https://jue.zenheart.site/install.sh with codex, claude or grok and en. On Windows use https://jue.zenheart.site/install.ps1 with -Agent codex, -Agent claude or -Agent grok and -Lang en.
Install missing user-level Node.js and npm and add jue to PATH. Preserve project files and existing skills. Show same-name differences first. Verify jue --version and confirm the installer’s --base-skills verification (--check) passed for the current Agent’s jue/SKILL.md and references/ from the installed base preset. If the sandbox blocks a write, request permission for this installer only. If unavailable, tell me what is missing and give me the matching terminal command. Continue only after verification.
Return here, run jue inspect --assets and list Agent markers and skills. For a whole configuration, ask which Agent to read and which to target, then preview where instructions, rules, commands, skills, subagents, hooks and MCP settings go and what is omitted. For one item, suggest a candidate and a check. If none fits, ask for a demonstration. Ask before reading history, adding another Agent, installing system tools, publishing or enabling background sync.
```

Open a fresh session. Select `$jue` in Codex, enter `/jue` in Claude Code or ask Grok Build to use the jue skill. Try one request at a time.

- Find one reusable skill in this project. Show me its source and attachments.
- Capture review and its checklist for this project. Compare duplicates first.
- Use our team checklist with my project instructions. Preview it for Codex.
- Take review to my other computer. Show which files will leave this device.

Verify by asking a new session to read a harmless line from the attachment. Check it against the source.

[Install](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) · [Compose](https://jue.zenheart.site/en/guide/presets.html) · [Sync](https://jue.zenheart.site/en/guide/cross-device-sync.html) · [Presets](https://jue.zenheart.site/en/ecosystem/presets.html) · [Plugins](https://jue.zenheart.site/en/ecosystem/plugins.html)
