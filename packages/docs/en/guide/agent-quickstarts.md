# Verify which skill the Agent found

Check files with `apply --check`, start a fresh session to check the skill path, then invoke the skill to read its attachment. These establish file consistency, discovery and actual use separately.

For the [quickstart](./getting-started.md), type `$` in Codex and choose `review` under the project’s `.agents/skills/review/`. In Claude Code use `/review` and check `.claude/skills/review/`. Ask the skill to read the attachment marker and expect `test marker`.

## Load four skills in a fresh project {#four-skills}

Run these commands in an empty directory using Bash or zsh. Replace `codex` on the first line with your target from the table. If the project already has a `package.json`, skip `npm init -y`.

```bash
target=codex
npm init -y
npm install -D ai-jue jue-preset-base "ai-jue-adapter-$target"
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

Use `target=cursor` for Grok Build. Use `--trust` only in trusted projects.

**Point OpenClaw at the test project.** From the directory where you ran `apply`, choose an unused profile name and set its workspace to the project.

```bash
openclaw --profile jue-skills-test config set agents.defaults.workspace "$PWD"
openclaw --profile jue-skills-test skills list --json
```

If a skill is missing, run `npm ls jue-preset-base` to check the version. Then check the project your Agent opened, OpenClaw’s `workspaceDir`, or Hermes’s `HERMES_HOME`. Once the skills appear, [check the four skill descriptions](./presets.md#install-base). These checks cover discovery and reading. Running a sync also requires a source and a target.

## Coverage

| Agent | Default Artifact | User-scope output | Native confirmation |
| --- | --- | --- | --- |
| Claude Code | project / Plugin | Declared context, Skills, MCP, and related capabilities | Plugin can run `claude plugin validate --strict`; project returns `unconfirmed` |
| Codex | project / Plugin | context, Skills, MCP; rules, commands, and MCP can degrade | Plugin has inventory confirmation; project and user return `unconfirmed` |
| Cursor layout (`cursor`) | project / Plugin | Skills, MCP | No official headless validator; returns `unconfirmed` with structural evidence for Plugin |
| OpenClaw | workspace / compatible-bundle | context, Skills, hooks in the user workspace | Isolated `openclaw config validate` path is available |
| Hermes | workspace / skill-plugin | context, Skills, MCP, cron under `.hermes` | Uses `tirith config validate` when available, otherwise returns `unconfirmed` |
| Antigravity / Agy | project / Plugin | `~/.gemini/AGENTS.md` and skills, rules, and settings under `~/.gemini/config/` | Plugin uses `agy plugin validate --strict --json`; project returns `unconfirmed` |

For `unconfirmed`, verify manually. Resolve errors before proceeding after `failed`. See [Agent profiles](../agents/) for paths and limitations.
