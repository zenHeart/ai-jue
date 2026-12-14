# ai-jue

<div align="center">

**Define once. Reuse your AI assets across Agents and devices.**

[![NPM version](https://img.shields.io/npm/v/ai-jue.svg?style=flat)](https://www.npmjs.com/package/ai-jue)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml/badge.svg)](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml)

**English** | [简体中文](README.md)

Turn existing Agent rules, Skills, and MCP configuration into one reusable asset
source, adapt it to Claude Code, Codex, Grok Build, OpenClaw, Hermes, or Antigravity / Agy, and reuse it
across projects and devices.

[**📖 Why the name ai-jue (AI 诀)?**](#why-the-name-ai-jue-ai-诀)

**Start from existing project assets:**

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

Other real scenarios:

```bash
# Promote Claude Code to user scope and reuse across projects
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user

# Restore from a personal asset repository with frozen sources
npx jue apply --config /path/to/asset-repo --all --check --frozen
```

Just want to finish a development task? [Copy a Prompt](packages/docs/en/guide/start-with-a-prompt.md),
no installation required.

</div>

---

<!-- TABLE OF CONTENTS -->
<details>
<summary>📖 Table of Contents</summary>

- [ai-jue](#ai-jue)
  - [Why the name ai-jue (AI 诀)?](#why-the-name-ai-jue-ai-诀)
  - [Why ai-jue?](#why-ai-jue)
  - [Quick Start](#quick-start)
    - [Adapt existing assets](#adapt-existing-assets)
    - [Promote to user scope](#promote-to-user-scope)
    - [Restore across devices](#restore-across-devices)
    - [Zero-install Prompt experience](#zero-install-prompt-experience)
  - [Common Scenarios](#common-scenarios)
  - [Core Features](#core-features)
    - [Minimal Knowledge Principle](#minimal-knowledge-principle)
    - [🎯 Multi-Preset Composition](#-multi-preset-composition)
    - [📁 Local Asset Extension](#-local-asset-extension)
    - [🔌 MCP Server Distribution](#-mcp-server-distribution)
    - [👀 Watch Mode](#-watch-mode)
    - [🛡️ Intelligent Coexistence](#️-intelligent-coexistence)
  - [Official Presets](#official-presets)
  - [How it Works](#how-it-works)
  - [CLI Commands](#cli-commands)
  - [Creating Your Own Preset](#creating-your-own-preset)
  - [Release Flow](#release-flow)
  - [Roadmap](#roadmap)
  - [Contributing](#contributing)
  - [License](#license)

</details>

---

## Why the name ai-jue (AI 诀)?

**“诀” (jué)**, in Chinese culture, represents highly concentrated knowledge and efficient guidance:

- **Mnemonic (口诀)**: Simplifying complex engineering instructions into easy, reusable guidance.
- **Secret Recipe (秘诀)**: AI collaboration strategies accumulated by top developers in a specific domain.
- **Knack (诀窍)**: The key assets that move AI output from mediocre to excellent.

`ai-jue` is not just a config conversion tool. It acts as an **AI experience filter** that turns fragmented ideas into structured presets for repeatable, shareable collaboration quality.

---

## Why ai-jue?

1. **Configuration Fragmentation**
   - **Problem**: Every AI editor has separate config surfaces (`.codex/`, `CLAUDE.md`, `.cursor/rules/`, etc.). Maintaining them manually across projects is costly.
   - **Solution**: Use one entry file `ai.config.js`; generate multi-tool configs automatically.

2. **Experience Fragmentation**
   - **Problem**: Valuable prompts/skills/context are often scattered in notes and hard to reuse.
   - **Solution**: Use `.ai/` as a structured asset workspace. Once mature, package assets through the Preset toolchain.

**Mission**: Make AI development capability standardized, engineered, and reusable - like ESLint for AI collaboration.

---

## Quick Start

### Adapt existing assets

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

`jue init --from` creates a minimal `ai.config.js` and `.ai/`. `--dry-run` and
`--check` are read-only; a real `apply` writes Artifacts atomically and invokes
the native confirmation path.

### Promote to user scope

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

Config still resolves from the current project or the asset repository selected
by `--config`; Artifacts write to each Agent's native user paths. All six built-in
Adapters declare user scope, but each target writes only its own capability subset.
For first use, follow [Six Agent Quick Paths](packages/docs/en/guide/agent-quickstarts.md)
and preview one target at a time. Do not treat `--all --scope user` as a universal
success path.

### Restore across devices

For Claude Code and Codex user skills, [connect your private repository](packages/docs/en/guide/cross-device-sync.md) once and review the first commit. Run `jue apply --sync` from any project to update. Enable background receive with `jue apply --sync --automatic on`.

To restore all configured assets from an existing checkout, run these commands in the asset repository.

```bash
cd /path/to/asset-repo
npm ci
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --dry-run --frozen
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --frozen
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --check --frozen
```

Track `ai.config.js`, `.ai/`, Preset sources, `package.json`, the package lock,
and `ai-jue.lock` when present. Do not synchronize credentials, sessions, caches,
or `node_modules/`.

### Zero-install Prompt experience

Open the project directory in a coding Agent that can read project files, copy
the text below, and replace the bracketed task:

```text
You are my engineering collaborator. Read the current project, restate my goal, then give me a minimal plan, affected scope, and verification approach. After I confirm the direction, implement in small steps, preserve existing behavior, and report only checks that actually ran.

My task is: [describe the task]
```

See [Start with a Prompt](packages/docs/en/guide/start-with-a-prompt.md) for more
scenarios.

### Generate a distributable Plugin

```bash
npx jue apply --adapter cursor --artifact plugin
npx jue apply --adapter claude-code --artifact plugin
npx jue apply --adapter codex --artifact plugin
```

Grok Build 2.x reads project skills from the `cursor` Adapter. See the [Grok Build project skill check](https://jue.zenheart.site/en/guide/agent-quickstarts.html#four-skills).

Cursor Plugin output includes `.cursor-plugin/plugin.json` plus root-level
`rules/`, `skills/`, etc. See
[`packages/ai-jue-adapter-cursor/fixtures/README.md`](packages/ai-jue-adapter-cursor/fixtures/README.md)
for local loading steps.

## Common Scenarios

| Scenario | Prompt to copy | What you get first |
| --- | --- | --- |
| Implement a feature | "Add [feature]. Show the affected scope and verification plan, then wait for my confirmation." | Minimal plan, file list, verification commands |
| Fix a defect | "Reproduce [steps], find the root cause, make the smallest fix, and add a regression test." | Reproduction evidence, root cause, fix scope |
| Review code | "Review the current changes by severity. Give a file, line, and evidence for each finding." | Prioritized findings |
| Understand a project | "Trace the main flow from user request through data processing. Identify entry points and risks." | Traceable flow and key files |

See [Start with a Prompt](packages/docs/en/guide/start-with-a-prompt.md) for complete examples.

---

## Core Features

### Minimal Knowledge Principle

`ai-jue` reuses mainstream tool conventions instead of inventing new concepts:

- Root `AGENTS.md`: auto-injected as global context when present
- `skills/`: skill assets
- `AGENTS.md`: global system context and constraints
- `commands/`: custom commands
- `rules/`: project rules
- `agents/`: custom agents (canonical term)
- `hooks/`: lifecycle hooks
- `tools/<tool>/`: tool-specific escape hatch config
- `ai.config.js`: unified runtime/config entry
- `.ai/`: local asset workspace for later preset publishing

Terminology policy:

- Canonical name is `agents`.

### 🎯 Multi-Preset Composition

```javascript
// ai.config.js
export default {
  presets: ['base', 'my-team-preset']
}
```

`AGENTS.md` merge behavior under nested presets:

- Layered append semantics (no replacement)
- Order: dependency presets -> current preset -> `.ai/AGENTS.md` -> root `AGENTS.md` -> `ai.config.js context.global`
- Structured capabilities (`rules/commands/...`) still use deep object merge where later values override earlier ones

The canonical capability inputs are:

- `context.global`
- `rules`
- `commands`
- `skills`
- `agents`
- `hooks`
- `mcp.servers`
- `tools.<tool>`

Semantics:

- `context.global` uses layered append semantics
- structured capabilities use deep object merge
- structured `hooks` stay structured until adapter mapping

### 📁 Local Asset Extension

```javascript
// ai.config.js
export default {
  presets: ['base'],
  skills: {
    deploy: { prompt: 'Deploy this project using its documented release process.' }
  }
}
```

### 🔌 MCP Server Distribution

```javascript
// ai.config.js
export default {
  presets: ['base'],
  mcp: {
    servers: {
      'my-db': { command: 'npx', args: ['@myteam/mcp-server-db'] }
    }
  }
}
```

### 👀 Watch Mode

```bash
npx jue apply --all --watch
```

### 🛡️ Intelligent Coexistence

- `.md`: update only `<!-- AI-JUE:START -->` ... `<!-- AI-JUE:END -->` blocks.
- `.json`: deep-merge managed fields without clobbering user fields.

---

## Official Presets

| Preset | Description | Install |
| --- | --- | --- |
| **jue-preset-base** | Four skills for development, asset extraction, local reuse, and cross-device restore, plus nine coding commands | `npm i -D jue-preset-base` |

---

## How it Works

```
ai.config.js          →  Load Presets & Merge Config  →  Adapter Plugins Generate Files
┌──────────────┐       ┌───────────────────┐    ┌─────────────────────────┐
│ presets: ['base']│ → │  ai-jue-core       │ → │ adapter-claude → CLAUDE.md + .claude/* │
│ mcp: {...}    │      │  (Micro-kernel)    │    │ adapter-cursor → AGENTS.md + .cursor/* (project) or Plugin tree (--artifact plugin) │
│ commands: {}  │      │  Merge & Normalize │    │ adapter-codex  → AGENTS.md + .codex/*  │
└──────────────┘       └───────────────────┘    └─────────────────────────────────────────┘
```

> Detailed architecture: [architecture/index.md](packages/docs/en/architecture/index.md)

---

## CLI Commands

New projects use the core commands `jue init`, `jue apply`, and `jue inspect` (plus `jue capability update` and `jue extension validate` when needed). Planned capabilities are tracked in
[Implementation Status](packages/docs/en/developer/implementation-status.md).

```bash
npx jue init --from claude --yes # Extract existing Agent assets and create minimal config
npx jue inspect --diagnostics # Read-only project Skill-link diagnostics
npx jue inspect --extension <pkg> --diagnostics # Inspect an Extension and apply readiness
npx jue apply --adapter codex --dry-run # Preview target changes without writing
npx jue apply --adapter codex # Apply a specific Adapter
npx jue apply --all --skip-unsupported # Explicitly skip static unsupported capabilities
npx jue apply --config /path/to/asset-repo --all # Apply from an external asset repository
npx jue apply --adapter claude --scope user # Write to Claude Code's native user path
npx jue apply --all --check --frozen # Frozen CI check
npx jue apply --all --watch # Watch and re-apply
npx jue apply --adapter cursor --artifact plugin # Generate a distributable Cursor Plugin
npx jue capability update # Update external Capability references
npx jue extension validate <path-or-pkg> [--load] # Validate Extension package metadata and loading
```

> **Legacy commands (deprecated)**: `jue format`, `jue validate`, `jue check`, `jue list`, and `jue create-preset` are deprecated, emit a deprecation warning at runtime, and are scheduled for removal in the **next major release**. New projects should use `jue init`, `jue apply` (including `--check`), and `jue inspect`.

---

## Creating Your Own Preset

A Preset is a standard npm package containing `package.json` and capability
directories (see [creating-a-preset.md](packages/docs/en/guide/creating-a-preset.md)).
Create the minimal package structure manually:

Generated preset structure:

```
jue-preset-my-team/
├── package.json
├── AGENTS.md
├── skills/
├── commands/
├── rules/
├── agents/
├── hooks/
└── tools/
    ├── codex/
    └── cursor/
```

Once published to npm, team members install and enable it with:

```bash
npm install -D jue-preset-my-team
# ai.config.js → presets: ['my-team']
npx jue apply --all
```

> Full guide: [creating-a-preset.md](packages/docs/en/guide/creating-a-preset.md)

---

## Release Flow

This repository uses a "local version/tag orchestration -> GitHub Actions publish" model.

```bash
npm run release
```

`npm run release` now triggers the `prerelease` hook first:

```bash
npm run release-gate:v1.1
```

The release gate checks:

1. Workspace build (`npm run build`)
2. Full test suite (`npm test`)
3. Docs build (`npm run docs:build`)
4. Package metadata consistency (`check-consistency`)
5. Base preset i18n structure (`check-base-i18n`)
6. Bootstrap smoke for base/internal (`smoke-apply`)
7. Release package privacy scan (`npm run privacy-scan:release`)
8. Production dependency security audit (`npm audit --audit-level=high --omit=dev`)
9. Required release files (`release-note.md`, `packages/ai-jue/CHANGELOG.md`)

After the gate passes, `release` continues to:

1. Detect changed packages from git diff/tag history
2. Let you choose versioning strategy (patch/minor/major)
3. Generate changelog, create tags, and push

Publish workflow is triggered when:

1. Changes are pushed/merged into `main`
2. The commit includes `release-note.md` changes (see `.github/workflows/release.yml`)

Then GitHub Actions performs npm publish via OIDC trusted publishing.

For a new package, a maintainer first runs `npm stage publish --access public` with an
interactive npm login. npm creates a public placeholder. The maintainer approves the actual
version in Staged Packages with two-factor authentication and adds a GitHub Actions
Trusted Publisher in the package settings. Use repository `zenHeart/ai-jue`, workflow
`release.yml`, and allow `npm publish`. Later versions are published by the workflow with
short-lived OIDC credentials.

---

## Roadmap

- [x] **v0.1** — MVP: `apply` command + repository self-hosting
- [x] **v0.2** — `init` / `check` / `extends` / official presets
- [x] **v1.0** — `create-preset` command + full documentation
- [x] **v2.0** — `--watch` mode + unified Core executor across Adapters
- [ ] **VS Code Extension** — Private unpublished prototype in-repo (`packages/vscode-extension`), not yet released
- [ ] **Future** — Visual configuration tooling, advanced config expressions, more tool integrations

> Full roadmap: [TODO.md](TODO.md) and [roadmap.md](packages/docs/en/developer/roadmap.md)

---

## Contributing

Contributions are welcome! See **[DEVELOPER.md](DEVELOPER.md)** for local setup, building, testing, and debugging instructions.

1. Fork this repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

- 🐛 [Report an Issue](https://github.com/zenHeart/ai-jue/issues)
- 💡 [Feature Discussions](https://github.com/zenHeart/ai-jue/discussions)
- 📦 [Create a Preset](packages/docs/en/guide/creating-a-preset.md)

---

## License

[MIT](LICENSE)
