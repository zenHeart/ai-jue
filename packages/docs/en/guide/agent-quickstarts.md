# Agent Quick Paths

To migrate an existing Agent configuration, start with [Install and initialize](#_1-install-and-initialize). To use the official skills in an empty project, choose one target below.

## Load four skills in a fresh project {#four-skills}

Run these commands in an empty directory using Bash or zsh. Replace `codex` on the first line with your target from the table. If the project already has a `package.json`, skip `npm init -y`.

```bash
target=codex
npm init -y
npm install -D ai-jue jue-preset-base@1.3.0 "ai-jue-adapter-$target"
npx jue init --adapter "$target" --yes
npx jue apply --adapter "$target" --dry-run
npx jue apply --adapter "$target"
npx jue apply --adapter "$target" --check
```

Look for four `SKILL.md` files in the preview. After applying, follow the row for your Agent and look for **`ai-jue`, `jue-extract`, `jue-sync-local`, and `jue-sync-remote`**. The Jue check verifies generated files. The Agent’s own list shows whether it discovered the skills.

| Agent (target) | How to check | Fresh-project result (2026-12-12) |
| --- | --- | --- |
| Codex (`codex`) | Run `codex` at the project root and type `$` to search for skills. | Codex CLI 0.175.0 returned all four from `skills/list`, enabled and scoped to this project’s `.agents/skills/`. |
| Agy (`antigravity`) | Run `agy` at the project root and open `/skills`. | A fresh Agy 1.5.27 ACP session listed all four. This Adapter also writes the preset’s nine coding commands to `.agents/skills/`, bringing the project total to 13. |
| Grok Build 2.x (`cursor`) | At the project root, run `grok --trust inspect --json` and find the four names in `skills`. | Grok Build 2.0.15 listed all four from this project’s `.cursor/skills/`, with `userInvocable: true` and compatibility status `enabled`. |
| OpenClaw (`openclaw`) | If the project is already your workspace, run `openclaw skills list --json`. For a fresh test profile, use the commands below. | OpenClaw 2026.5.5 listed all four under `skills/`, each with source `openclaw-workspace` and `eligible: true`. |
| Hermes (`hermes`) | Run `HERMES_HOME="$PWD" hermes skills list --enabled-only` at the root of a dedicated test project. Hermes may write runtime state there. | Hermes built from the official v1.0.2 tag listed all four under `skills/general/`. Its native `skill_view` returned the matching skill body for each file. |

**Migrating from Cursor CLI.** Jue uses Grok Build 2.x for terminal sessions. Keep `target=cursor` in the install example so the published Adapter writes the layout Grok reads. Check that `grok --version` reports `[unified]`, and use `--trust` only in a project you trust. [Official migration guide](https://docs.grok.com/build/whats-new) (checked 2026-12-12).

**Signed in to Grok but still can’t see the skill menu?** At the project root, run `grok whoami --format json` and check `isAuthenticated`, then start `grok --trust`. In the 2.0.15 test, the field was `true`. The interactive session then showed **Unify your accounts** and required this legacy-plan account to switch to a unified X subscription. The account holder decides whether to migrate. The native inventory listed all four skills. Menu visibility and individual invocation remain unverified.

**Point OpenClaw at the test project.** From the directory where you ran `apply`, choose an unused profile name and set its workspace to the project.

```bash
openclaw --profile jue-skills-test config set agents.defaults.workspace "$PWD"
openclaw --profile jue-skills-test skills list --json
```

If a skill is missing, run `npm ls jue-preset-base` to check the version. Then check the project your Agent opened, OpenClaw’s `workspaceDir`, or Hermes’s `HERMES_HOME`. Once the skills appear, [choose a skill for your task](./presets.md). These checks cover discovery and reading. Running a sync also requires a source and a target.

## Coverage

| Agent | Default Artifact | User-scope output | Native confirmation |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | Declared context, Skills, MCP, and related capabilities | Plugin can run `claude plugin validate --strict`; project returns `unconfirmed` |
| Codex | project / Plugin | context, Skills, MCP; rules, commands, and MCP can degrade | Plugin has inventory confirmation; project and user return `unconfirmed` |
| Cursor layout (`cursor`) | project / Plugin | Skills, MCP | No official headless validator; returns `unconfirmed` with structural evidence for Plugin |
| OpenClaw | workspace / compatible-bundle | context, Skills, hooks in the user workspace | Isolated `openclaw config validate` path is available |
| Hermes | workspace / skill-plugin | context, Skills, MCP, cron under `.hermes` | Uses `tirith config validate` when available, otherwise returns `unconfirmed` |
| Antigravity / Agy | project / Plugin | `~/.gemini/AGENTS.md` and skills, rules, and settings under `~/.gemini/config/` | Plugin uses `agy plugin validate --strict --json`; project returns `unconfirmed` |

## 1. Install and initialize

Install only the source and target you need. This example takes Claude Code assets to Agy. To use Codex, Grok Build, OpenClaw, or Hermes, replace `antigravity` in the package name and target option with `codex`, `cursor`, `openclaw`, or `hermes`.

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-antigravity
```

When starting from Claude Code assets, preview the generated configuration:

```bash
npx jue init --from claude --adapter antigravity --dry-run --yes
```

If the extraction preview reports zero files, check the project root and [Claude source layout](./getting-started.md). Choose a rule you can recognize later in Agy.

After reviewing it, write the configuration and Canonical source:

```bash
npx jue init --from claude --adapter antigravity --yes
```

`init --from` currently reads source Artifacts from the project root and writes
the Canonical source to `.ai/`. It does not scan Agent user directories directly.
When `ai.config.*` already exists, initialization does not overwrite it. Update
the `extensions` and `targets` declarations instead.

## 2. Preview and apply one target at a time

Preview each target before writing:

```bash
npx jue apply --adapter antigravity --dry-run
```

After reviewing paths, conflicts, and degradation warnings, apply the targets you
need:

```bash
npx jue apply --adapter antigravity
npx jue apply --adapter antigravity --check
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

After applying the Agy example, check for drift and inspect the project:

```bash
npx jue apply --adapter antigravity --check
npx jue inspect --diagnostics
```

`unconfirmed` means the Adapter wrote the Artifact but no native validator is
available, or the confirmation command is missing on this machine. Open the target
Agent and ask it to read one generated Skill, rule, or workspace file. `failed`
means confirmation or writing failed and must be fixed before retrying.

See the [Agent support profiles](../agents/) for target paths, Artifact shapes,
and native commands.
