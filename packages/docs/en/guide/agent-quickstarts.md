# Agent Quick Paths

This page puts the smallest usable path for the six built-in Adapters in one
place. The shared flow is to install Adapters, extract source assets, preview
target changes, apply them, run checks, and ask the target Agent to read one
generated Skill or rule.

## Coverage

| Agent | Default Artifact | User-scope output | Native confirmation |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | Declared context, Skills, MCP, and related capabilities | Plugin can run `claude plugin validate --strict`; project returns `unconfirmed` |
| Codex | project / Plugin | context, Skills, MCP; rules, commands, and MCP can degrade | Plugin has inventory confirmation; project and user return `unconfirmed` |
| Cursor | project / Plugin | Skills, MCP | No official headless validator; returns `unconfirmed` with structural evidence for Plugin |
| OpenClaw | workspace / compatible-bundle | context, Skills, hooks in the user workspace | Isolated `openclaw config validate` path is available |
| Hermes | workspace / skill-plugin | context, Skills, MCP, cron under `.hermes` | Uses `tirith config validate` when available, otherwise returns `unconfirmed` |
| Antigravity / Agy | project / Plugin | `.agents/`, `AGENTS.md`, Skills, Rules, Agents, Hooks, MCP | Plugin uses `agy plugin validate --strict --json`; project returns `unconfirmed` |

## 1. Install and initialize

Install the Adapters you need. This command covers all six built-in targets:

```bash
npm install -D ai-jue jue-preset-base \
  ai-jue-adapter-claude ai-jue-adapter-codex ai-jue-adapter-cursor \
  ai-jue-adapter-openclaw ai-jue-adapter-hermes ai-jue-adapter-antigravity
```

When starting from Claude Code assets, preview the generated configuration:

```bash
npx jue init --from claude \
  --adapter codex --adapter cursor --adapter openclaw --adapter hermes --adapter antigravity \
  --dry-run --yes
```

After reviewing it, write the configuration and Canonical source:

```bash
npx jue init --from claude \
  --adapter codex --adapter cursor --adapter openclaw --adapter hermes --adapter antigravity \
  --yes
```

`init --from` currently reads source Artifacts from the project root and writes
the Canonical source to `.ai/`. It does not scan Agent user directories directly.
When `ai.config.*` already exists, initialization does not overwrite it. Update
the `extensions` and `targets` declarations instead.

## 2. Preview and apply one target at a time

Preview each target before writing:

```bash
npx jue apply --adapter claude --dry-run
npx jue apply --adapter codex --dry-run
npx jue apply --adapter cursor --dry-run
npx jue apply --adapter openclaw --dry-run
npx jue apply --adapter hermes --dry-run
npx jue apply --adapter antigravity --dry-run
```

After reviewing paths, conflicts, and degradation warnings, apply the targets you
need:

```bash
npx jue apply --adapter codex
npx jue apply --adapter cursor
npx jue apply --adapter openclaw
npx jue apply --adapter hermes
npx jue apply --adapter antigravity
```

`--skip-unsupported` only filters Canonical capabilities explicitly marked
`unsupported` by the Adapter. It does not bypass scope, Artifact-kind, extension
trust, or native-confirmation errors. Record the skipped capability names and
counts when using it:

```bash
npx jue apply --adapter hermes --skip-unsupported
```

## 3. User-scope paths

Select user-scope targets explicitly. Applying one target at a time avoids making
one target's unsupported capability block a whole batch:

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

The other targets write only their declared user-scope subsets:

```bash
npx jue apply --adapter codex --scope user --skip-unsupported --dry-run
npx jue apply --adapter cursor --scope user --skip-unsupported --dry-run
npx jue apply --adapter openclaw --scope user --skip-unsupported --dry-run
npx jue apply --adapter hermes --scope user --skip-unsupported --dry-run
npx jue apply --adapter antigravity --scope user --skip-unsupported --dry-run
```

OpenClaw user scope writes to `~/.openclaw/workspace/`. Hermes user scope writes
to `~/.hermes/`. Antigravity user scope writes to `~/.gemini/config/`. Project scope writes the workspace Artifact under the current
project root. Review the dry-run before accepting paths and degraded capabilities.

## 4. Verify

Run these checks after each real apply:

```bash
npx jue apply --adapter <target> --check
npx jue inspect --diagnostics
```

`unconfirmed` means the Adapter wrote the Artifact but no native validator is
available, or the confirmation command is missing on this machine. Open the target
Agent and ask it to read one generated Skill, rule, or workspace file. `failed`
means confirmation or writing failed and must be fixed before retrying.

See the [Agent support profiles](../agents/) for target paths, Artifact shapes,
and native commands.
