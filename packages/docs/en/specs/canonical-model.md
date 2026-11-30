# Specification: Shared Capability Structure

> Status: Accepted
> Version: 1.0.0

## 1. Goal

This document defines the single shared internal structure used between:

- user config (`ai.config.js`, presets, `.ai/`)
- core resolution (`load -> merge -> validate -> normalize`)
- adapters (prioritizing `claude-code`, `codex`, `openclaw`, `hermes`)

Adapters must consume the normalized shared structure instead of guessing private input shapes.

Note:

- This spec describes the target shared internal structure.
- When implementation differs, this specification remains the target contract;
  track the gap in [Implementation Status](../developer/implementation-status.md).

## 2. Supported Capability Set

### 2.1 Atomic capabilities (6)

- `rules`
- `commands`
- `skills`
- `agents`
- `hooks`
- `mcp.servers`

These six are the only atomic Capability types. No additional atomic
capability categories are allowed without going through the promotion path
in [Architecture](../architecture/).

### 2.2 Document-level context

- `context.global` — layered-append global context, not an atomic
  Capability (see §4.3).
A `CanonicalDocument` contains document-level `context` plus the six atomic
Capability collections. `context.global` is not independently addressable, but
it participates in provenance, merge, conversion, and round-trip validation.

`tools.<target>` is project or Preset target configuration, not Canonical DSL.
Core separates it before normalization and passes it only to the current target
Adapter.

## 3. Canonical Shapes

### 3.1 Global Context

```ts
context?: {
  global?: string
}
```

`context.global` is text content merged by layered append semantics.

### 3.2 Rules

```ts
rules?: Record<string, {
  content?: string
  prompt?: string
  description?: string
  globs?: string | string[]
  alwaysApply?: boolean
}>
```

Normalization rule:

- `prompt` may be accepted as input compatibility.
- normalized adapters should consume `content` as the standard rule body.

### 3.3 Commands

```ts
commands?: Record<string, {
  prompt?: string
  content?: string
  description?: string
  triggers?: string[]
  disableModelInvocation?: boolean
  userInvocable?: boolean
}>
```

Target normalization rule:

- `content -> prompt` compatibility is preserved.
- normalization mirrors `content` and `prompt`.
- commands without a non-empty executable body fail canonical validation.

### 3.4 Skills

```ts
skills?: Record<string, {
  name?: string
  prompt?: string
  content?: string
  description?: string
  allowedTools?: string[]
  "allowed-tools"?: string[]
  disableModelInvocation?: boolean
  userInvocable?: boolean
  references?: Record<string, string>
  scripts?: Record<string, string>
  assets?: Record<string, string>
  files?: Record<string, string> // root-relative Skill sidecars
}>
```

`files` preserves safe paths beside `SKILL.md` and in custom subdirectories;
the standard `references`, `scripts`, and `assets` namespaces remain separate.
Binary values use `{ content, encoding: "base64" }`.

Normalization rule:

- `prompt` and `content` are mirrored so adapters can consume either one without silent drops.

### 3.5 Agents

```ts
agents?: Record<string, {
  name?: string
  prompt?: string
  content?: string
  description?: string
  skills?: string[]
}>
```

Normalization rule:

- `prompt` and `content` are mirrored.

### 3.6 Hooks

```ts
hooks?: Record<string,
  string |
  {
<<<<<<< HEAD
    script: string
    commandWindows?: string
=======
    script?: string
    scriptWindows?: string
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
    matcher?: string
    tools?: string[]
    type?: string
    async?: boolean
    timeout?: number
  } |
  Array<{
<<<<<<< HEAD
    script: string
    commandWindows?: string
=======
    script?: string
    scriptWindows?: string
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
    matcher?: string
    tools?: string[]
    type?: string
    async?: boolean
    timeout?: number
  }>
>
```

Target normalization rule:

- At least one of `script` and `scriptWindows` must be present. When `script` starts with a POSIX inline environment assignment, `jue validate` warns that `scriptWindows` or a cross-platform wrapper is needed.

- structured hook objects must be preserved.
- adapters may degrade unsupported hook metadata, but core must not flatten them prematurely.
- arrays mean multiple canonical hook definitions for the same event.
- tool-native hook arrays are not canonical input and belong under `tools.<tool>`.

### 3.7 MCP

```ts
mcp?: {
  servers?: Record<string, {
    command?: string
    url?: string
    type?: string
    args?: string[]
    env?: Record<string, string>
    headers?: Record<string, string>
    disabled?: boolean
    autoApprove?: string[]
    scope?: "local" | "project" | "user"
  }>
}
```

## 4. Merge Rules

### 4.1 Structured Capabilities

`rules / commands / skills / agents / hooks / mcp` use deep object merge.

Later layers override earlier layers for the same key.

### 4.2 Preset and `.ai` Directory Mapping

- root `AGENTS.md` -> `context.global`
- `rules/<name>/prompt.md` -> `rules.<name>`
- `commands/<name>/prompt.md` -> `commands.<name>`
- `skills/<name>/SKILL.md` -> `skills.<name>`
- `agents/<name>/prompt.md` -> `agents.<name>`
- `hooks/<name>/index.json` -> `hooks.<name>`
- root `mcp.json` -> `mcp`
- `tools/<tool>/config.json` -> non-Canonical configuration for that target

The root `mcp.json` shape is identical to the canonical `mcp` object:
`{"servers": {...}}`.

### 4.3 Global Context

`context.global` is merged by append order:

1. nested preset dependency chain
2. current preset
3. `.ai/AGENTS.md`
4. root `AGENTS.md`
5. `ai.config.js context.global`

This is additive, not replace semantics.

## 5. Adapter Mapping Boundary

### 5.1 Claude

Declared capabilities (`packages/ai-jue-adapter-claude/src/index.ts`): `rules`, `commands`, `skills`, `agents`, `hooks`, and `mcp` are all `supported`; `supportedScopes: ["project", "user"]`.

#### 5.1.1 Project (and user scope)

- `context.global` -> root `CLAUDE.md` (project scope, written directly in a managed block) or `~/.claude/CLAUDE.md` (user scope); read resolves `@<path>` imports up to 5 levels deep
- `rules` -> `.claude/rules/*.md` (`globs` maps to `paths` frontmatter)
- `commands` -> `.claude/commands/*.md`
- `skills` -> `.claude/skills/*/SKILL.md` (with `references/`, `scripts/`, `assets/`, and `files`)
- `agents` -> `.claude/agents/*.md`
- `hooks` -> `.claude/settings.json` (`hooks` key)
- `mcp.servers` -> `.mcp.json` (project scope) or the `mcpServers` key in `~/.claude.json` (user scope)
- target-specific settings -> `tools.claude` merged into `.claude/settings.json`

#### 5.1.2 Plugin (project scope only)

- manifest -> `.claude-plugin/plugin.json`
- `rules` -> `rules/*.md`
- `commands` -> `commands/*.md`
- `skills` -> `skills/*/SKILL.md`
- `agents` -> `agents/*.md`
- `hooks` -> `hooks/hooks.json` (`{ hooks }`)
- `mcp.servers` -> root `.mcp.json`

Plugins omit `context.global` and project-only `tools.claude` settings.

### 5.2 Cursor

Declared capabilities (`packages/ai-jue-adapter-cursor/src/index.ts`): `rules`, `commands`, `skills`, `agents`, `hooks`, and `mcp` are all `supported`; `supportedScopes` defaults to `["project"]`.

#### 5.2.1 Project

- `context.global` -> root `AGENTS.md`
- `rules` -> `.cursor/rules/*.mdc`
- `commands` -> `.cursor/commands/*.md`
- `skills` -> `.cursor/skills/*/SKILL.md`
- `agents` -> `.cursor/agents/*.md`
- `hooks` -> `.cursor/hooks.json` (`{ version: 1, hooks }`)
- `mcp.servers` -> `.cursor/mcp.json`
- user-scoped `mcp.servers` -> `~/.cursor/mcp.json`; user scope emits MCP only
- target-specific settings -> `tools.cursor` -> `.cursor/settings.json`, ignore files
- `tools.cursor.marketplace` -> `.cursor-plugin/marketplace.json` using
  Cursor's multi-plugin repository fields. Each `plugins[].source` is a
  repository-relative path.

#### 5.2.2 Plugin

- manifest -> `.cursor-plugin/plugin.json` (`name` required; `variables` is target-private passthrough)
- `rules` -> `rules/*.mdc`
- `commands` -> `commands/*.md`
- `skills` -> `skills/*/SKILL.md`
- `agents` -> `agents/*.md`
- `hooks` -> `hooks/hooks.json` (`{ hooks }`, no `version`)
- `mcp.servers` -> root `mcp.json`
- `tools.cursor.marketplace` -> `.cursor-plugin/marketplace.json` using
  Cursor's multi-plugin repository fields. Each `plugins[].source` is a
  repository-relative path.

Plugins omit `context.global` and project-only `tools.cursor` settings.
The marketplace is a distribution index outside the Canonical DSL. The Read
contract covers one Plugin's capabilities, while the marketplace index remains
target-side configuration and multi-source selection stays with the caller.
Index metadata stays outside Canonical fields.

### 5.3 Codex

Declared capabilities (`packages/ai-jue-adapter-codex/src/index.ts`): `skills`, `agents`, and `hooks` are `supported`; `rules`, `commands`, and `mcp` are `degraded`; `supportedScopes` defaults to `["project"]`.

#### 5.3.1 Project

- `context.global` -> root `AGENTS.md` (managed block)
- `rules` -> `degraded` (no separate rules directory; rules fold into `AGENTS.md` via `context.global`)
- `commands` -> `degraded` (no standalone persisted command files; read/write no-op)
- `skills` -> `.agents/skills/*/SKILL.md` (with `references/`, `scripts/`, `assets/`, and `files`)
- `agents` -> `.codex/agents/*.toml`
- `hooks` -> `.codex/hooks.json` (`hooks` key; supports `commandWindows`)
- `mcp.servers` -> `degraded` (reads `[mcp_servers.*]` from `.codex/config.toml` with credential checks; project write is a no-op)

#### 5.3.2 Plugin

- manifest -> `.codex-plugin/plugin.json`
- `skills` -> `skills/*/SKILL.md`
- `mcp.servers` -> root `.mcp.json` (`project` scope only)
- `agents` and `hooks` follow their standard mappings; Plugins omit `context.global`.

### 5.4 OpenClaw

Declared capabilities (`packages/ai-jue-adapter-openclaw/src/index.ts`): `skills` and `hooks` are `supported`; `rules`, `commands`, `agents`, and `mcp` are `degraded`; `supportedScopes` defaults to `["project"]`.

#### 5.4.1 Workspace

- `context.global` -> root `AGENTS.md` (managed block)
- `skills` -> `skills/*/SKILL.md` (with `references/`, `scripts/`, `assets/`, and `files`)
- `hooks` -> `hooks/<name>/HOOK.md` + `handler.js` (shell command hooks are wrapped as valid CommonJS handlers)
- `rules` / `commands` / `agents` -> `degraded` (no per-workspace directories; read/write no-op)
- `mcp.servers` -> `degraded` (reads `mcp.servers` from `openclaw.json` with credential checks; does not write global config)

#### 5.4.2 Compatible Bundle

- Delegates to a target Plugin layout per `tools.openclaw.bundleFormat` (`auto` | `claude` | `codex` | `cursor`; `auto` selects only Claude or Codex, picking Codex when hooks are present). When delegating to Codex with hooks, emits OpenClaw-native `hooks/<name>/HOOK.md` + `handler.js`.

### 5.5 Hermes

Declared capabilities (`packages/ai-jue-adapter-hermes/src/index.ts`): `skills` and `mcp` are `supported`; `commands` and `agents` are `degraded`; `rules` and `hooks` are `unsupported`; `supportedScopes` defaults to `["project"]`.

#### 5.5.1 Workspace

- `context.global` -> root `MEMORY.md` (managed block)
- `skills` -> `skills/<category>/<name>/SKILL.md` (with `references/`, `scripts/`, `assets/`; flat keys fall back to the `general` category on write and strip symmetrically on read)
- `mcp.servers` -> `mcp.servers` key in `config.yaml` (YAML deep merge preserving unmanaged keys)
- `commands` / `agents` -> `degraded` (per-workspace no-op)
- `rules` / `hooks` -> `unsupported`
- target-specific settings -> `tools.hermes.cron` passed via `WriteContext.toolsConfig` / `ReadContext.tools` to `cron/jobs.json`

#### 5.5.2 Skill Plugin

- manifest and entry -> `plugin.yaml` + managed `__init__.py` (registers skills only)
- `skills` -> flat `skills/<name>/SKILL.md`

## 6. Validation Policy

- invalid shared structure should fail in core validation
- adapters must not silently invent unsupported top-level capabilities
- unsupported target-tool features must be degraded explicitly, not ignored silently
