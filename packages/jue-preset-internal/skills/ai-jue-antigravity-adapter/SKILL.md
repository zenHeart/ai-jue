---
name: ai-jue-antigravity-adapter
description: Build, inspect, and verify ai-jue assets for Google Antigravity project and plugin Artifacts.
---

# ai-jue Antigravity Adapter

Use this skill when a Preset needs to produce or review an Antigravity
(`agy`) Artifact. The native mapping is defined in
`../adapter-creator/references/antigravity-native-mapping.md`.

## Workflow

1. Select `project`, `user`, or `plugin` from the requested Artifact. Keep
   project context in `AGENTS.md` and plugin metadata in `plugin.json`.
2. Map rules, skills, agents, hooks, and MCP through the `.agents/` component
   root for a project. Keep user output under `~/.gemini/config/`.
3. Render Canonical commands as named skill folders and report the degraded
   capability in Adapter metadata.
4. Reject literal MCP credentials. Use runtime environment references such as
   `${AGY_TOKEN}`.
5. Run the Adapter contract suite and the isolated plugin validator. Record a
   project runtime smoke test separately because the project surface has no
   documented headless validator.

## Acceptance

- A second apply produces no changes.
- Existing unmanaged JSON keys and Markdown prose remain intact.
- `agy plugin validate --strict --json` passes for plugin Artifacts.
- Documentation names the actual native paths and states the confirmation
  boundary.
