# ai-jue

<div align="center">

**Reshaping AI Collaboration Paradigm: Transforming fragmented development experience into standardized project assets**

[![NPM version](https://img.shields.io/npm/v/ai-jue.svg?style=flat)](https://www.npmjs.com/package/ai-jue)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml/badge.svg)](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml)

**English** | [简体中文](README.md)

Standardize project AI capabilities (Prompts, Skills, MCP Servers), automatically adapting to Claude Code / Cursor / Codex.

[**📖 Why the name ai-jue (AI 诀)?**](#why-the-name-ai-jue-ai-诀)

```bash
<<<<<<< HEAD
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-cursor ai-jue-adapter-codex
=======
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex ai-jue-adapter-cursor
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
npx jue apply --all
```

</div>

---

<!-- TABLE OF CONTENTS -->
<details>
<summary>📖 Table of Contents</summary>

- [ai-jue](#ai-jue)
  - [Why the name ai-jue (AI 诀)?](#why-the-name-ai-jue-ai-诀)
  - [Why ai-jue?](#why-ai-jue)
  - [Quick Start](#quick-start)
    - [1. Installation](#1-installation)
    - [2. Create Configuration](#2-create-configuration)
    - [3. Generate Config Files](#3-generate-config-files)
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

## Generic Extensibility and Self-Hosting

`ai-jue` uses six stable concepts for its extension boundary. Capability is an
atomic ability, Agent is the host being adapted, Adapter converts between the
Canonical DSL and the native host surface, Artifact is the capability set or
output consumed by the target, Preset composes and distributes Capabilities,
and Extension registers executable Adapters and mappings. Plugin, Bundle, and
configuration directories are Artifact forms.

The same mechanism serves external targets and ai-jue itself. To build a new
Capability or Agent, declare assets in a Preset, register the Capability and
Adapter metadata through an Extension, then reuse Core's resolution, diff,
authorization, execution, and confirmation contracts. `jue-preset-internal`
uses this path for governance, extension authoring, test, and documentation
assets so the tool can extend itself with its own capability set.

The target is for a new integration to add Extension and Adapter code without
target-specific branches in Core, the CLI, or existing Adapters. See the
[Extensibility and Self-Hosting Principles](packages/docs/architecture/extensibility.md)
and the [implementation status](packages/docs/en/developer/implementation-status.md)
for the contract and current blockers.

---

## Quick Start

### 1. Installation

```bash
<<<<<<< HEAD
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-cursor ai-jue-adapter-codex
=======
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex ai-jue-adapter-cursor
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
```

### 2. Create Configuration

```javascript
// ai.config.js
export default {
  presets: ['base'],
  extensions: [
    'ai-jue-adapter-claude',
    'ai-jue-adapter-codex',
    'ai-jue-adapter-cursor'
  ]
}
```

### 3. Generate Config Files

```bash
npx jue apply --all
```

On first run in a new project, if no `ai.config.js` is detected, `jue apply` starts the initialization guide.
The guide writes the minimum project configuration. Automatic discovery remains bounded by configured `extensions` or `targets`.
It does not create an empty `.ai` scaffold by default; `.ai` is created later only for progressive local asset enhancement.

Done! `ai-jue` generates tool files automatically:

```
✓ CLAUDE.md / .claude/*              — Claude Code (project)
✓ AGENTS.md / .cursor/*              — Cursor (project, default)
✓ AGENTS.md / .codex/*               — Codex CLI (project)
```

Install Claude Code user-scope capabilities from the current project configuration:

```bash
npx jue apply --adapter claude --scope user
```

Configuration is still resolved from the current project while Artifacts are written to Claude Code's native user paths (such as `~/.claude/skills/`). `--scope` takes precedence over `targets.<adapter>.scope`, and the default remains `project`. Currently only the Claude Adapter declares `user` scope; other built-in Adapters return an explicit error before writing.

To generate a **distributable Plugin** (Claude / Codex / Cursor):

```bash
npx jue apply --adapter cursor --artifact plugin
npx jue apply --adapter claude-code --artifact plugin
npx jue apply --adapter codex --artifact plugin
```

Cursor Plugin output includes `.cursor-plugin/plugin.json` plus root-level `rules/`, `skills/`, etc. See
[`packages/ai-jue-adapter-cursor/fixtures/README.md`](packages/ai-jue-adapter-cursor/fixtures/README.md) for local loading steps.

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
| **jue-preset-base** | General best practices (code review, Git workflow, error handling) | `npm i -D jue-preset-base` |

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
npx jue init              # Interactive configuration initialization
npx jue inspect --diagnostics # Read-only diagnostics for project-layer Skill links (general filters are Planned)
npx jue inspect --extension <pkg> --diagnostics # Inspect an Extension and project apply readiness
npx jue apply --adapter codex --dry-run # Preview changes (Implemented for Claude/Codex/Cursor/OpenClaw/Hermes via the Core executor)
npx jue apply --adapter codex # Apply a specific target adapter
npx jue apply -a          # Apply all discovered adapters (same as --all)
npx jue apply             # Detect only trusted extensions or target packages through Adapter metadata
npx jue apply --adapter cursor --artifact plugin  # Generate a distributable Cursor Plugin
npx jue apply --adapter claude --scope user # Install Claude user-scope capabilities
npx jue apply --lang zh   # Runtime language override (same as AI_JUE_LANG=zh)
npx jue apply --all --watch  # Watch and re-apply with explicit adapters
npx jue apply --adapter codex --check # CI drift check and native confirmation (Implemented for Claude/Codex/Cursor/OpenClaw/Hermes)
npx jue capability update # Update external Capability references
npx jue extension validate <path-or-pkg> [--load] # Validate Extension package metadata and loading
```

> **Legacy commands (deprecated)**: `jue format`, `jue validate`, `jue check`, `jue list`, and `jue create-preset` are deprecated, emit a deprecation warning at runtime, and are scheduled for removal in the **next major release**. New projects should use `jue init`, `jue apply` (including `--check`), and `jue inspect`.

---

## Creating Your Own Preset

A Preset is a standard npm package containing `package.json` and capability directories (see [creating-a-preset.md](packages/docs/en/guide/creating-a-preset.md)). You can also temporarily use the legacy scaffold command `create-preset` (**deprecated**, scheduled for removal in the next major release):

```bash
npx jue create-preset my-team
```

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
