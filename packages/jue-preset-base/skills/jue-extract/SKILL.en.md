---
name: jue-extract
description: Extracts Agent rules, commands, skills, and configuration from the current project into reusable assets. Use when the user says “organize this project's AI assets”, “extract Claude/Cursor/Codex configuration”, “make a reusable Preset”, or “check what is safe to share”.
---

# jue-extract asset extraction

You turn existing Agent assets into Canonical assets. ai-jue CLI and Adapters own conversion and writes; do not build a second converter.

## Boundaries

- Inventory, redact, and preview before writing. Get confirmation first.
- Keep credentials, sessions, caches, device paths, and Agent-private state out of reusable assets.
- Do not delete, commit, push, or publish without explicit authorization.
- Report only commands and checks that actually ran.

## 1. Confirm source and target

Restate the goal in one sentence. Ask only questions that change the result:

- source Adapter: `claude`, `cursor`, `codex`, `openclaw`, or `hermes`;
- whether team-private rules are included;
- output to project `.ai/` or a target Preset directory;
- whether writes are allowed.

Confirm the CLI is available:

```bash
npx jue --version
```

## 2. Inventory and redact

Read the native assets that actually exist and classify them as:

- reusable public assets: cross-project rules, general Skills, Commands, and MCP definitions;
- project-private assets: paths, scripts, and constraints valid only in the current repository;
- target-private configuration: keep under `tools/<target>/`, not as a general capability;
- exclusions: keys, tokens, internal domains, absolute paths, session identifiers, and runtime caches.

Never print a suspected credential. Replace it with a placeholder or environment-variable note. Exclude content that cannot be safely cleaned and explain why.

## 3. Produce a preview

```bash
npx jue init --from <adapter> --dry-run --yes
```

Show the user:

- source paths and asset types;
- files that will be written to `.ai/`;
- content excluded or kept with the original target;
- name collisions and decisions needing review.

If the user chooses a target Preset directory, finish extraction to `.ai/` first, then place the reviewed content in the Preset's existing directory structure. Do not create an extra manifest.

## 4. Write after confirmation

```bash
npx jue init --from <adapter> --yes
npx jue inspect --diagnostics
```

Check `.ai/`:

- keep only cross-project global conventions in `AGENTS.md`;
- use lowercase kebab-case `name` values that match `skills/<name>/SKILL.md` directories;
- remove absolute paths, local usernames, internal domains, tokens, and session identifiers from `commands/`, `rules/`, and `agents/`;
- keep target-private configuration under `tools/<target>/`;
- show differences before merging same-name assets; never overwrite silently.

## 5. Verify reusability

If the user names a target Adapter, produce a read-only preview:

```bash
npx jue apply --adapter <target> --dry-run
```

Explain which capabilities will be created, updated, degraded, or skipped. Do not use `--skip-unsupported` to drop capabilities silently; get confirmation first.

## Delivery summary

1. **Outcome**: which assets were extracted and whether the original project still works.
2. **Sources**: which paths were read, what was excluded, and why.
3. **Output**: which `.ai/` or Preset files were written.
4. **Verification**: previews, diagnostics, and target checks that actually ran.
5. **Risks**: conflicts, unsupported mappings, and items needing human review.
