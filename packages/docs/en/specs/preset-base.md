# jue-preset-base Specification

> Status: Draft
> Version: 1.4.0

## 1. Positioning

`jue-preset-base` provides four bilingual skills for discovering, capturing, composing, adapting and sharing assets. The npm package includes dependencies on the CLI and the Claude Code and Codex Adapters.
## 2. Canonical structure

```text
packages/jue-preset-base/
├── AGENTS.md
├── AGENTS.en.md
├── commands/<command-id>/prompt.md
├── commands/<command-id>/prompt.en.md
├── skills/<skill-id>/SKILL.md
├── skills/<skill-id>/SKILL.en.md
└── package.json
```

Command metadata lives in prompt frontmatter; Skill metadata lives in
`SKILL.md` frontmatter.

## 3. Core capabilities

### 3.1 Global meta-rules

`AGENTS.md` defines intent clarification, architecture-first work, complete
verification, and reviewable delivery.

### 3.2 User command set

| Command | Outcome |
| --- | --- |
| `impl` | Clarify, design, implement, verify |
| `fix` | Reproduce, root cause, fix, regress |
| `review` | Functional and non-functional review |
| `refactor` | Behavior-preserving refactor |
| `explain` | Explain architecture, data flow, constraints |
| `test` | Boundary and failure-path tests |
| `doc` | Low-burden user documentation |

Storage IDs are Canonical command IDs.

### 3.3 Asset-operation Skills

| Skill | Outcome |
| --- | --- |
| `ai-jue` | Select a workflow for the active Agent and asset scope |
| `jue-extract` | Review recurring topics and capture sanitized project or personal skills |
| `jue-sync-local` | Preview, apply, and verify across Agents, projects, or user scope |
| `jue-sync-remote` | Privacy checks, Git synchronization, and frozen restore on a new device |

Skills orchestrate user interaction and verification. ai-jue CLI and Adapters
own conversion and writes.

### 3.4 Extension commands

`optimize` and `security` may be distributed as ordinary commands without
changing the Canonical Capability set.

### 3.5 Commit suggestions

Commit types are output suggestions, not Capabilities or side effects. The user
always decides whether to commit.

## 4. Bilingual consistency

`AGENTS.md`/`AGENTS.en.md`, prompt variants, and
`SKILL.md`/`SKILL.en.md` variants remain semantically equivalent. Language never
changes behavior, permission, or acceptance.

## 5. Quality target

The `review` command targets zero-edit output as a quality direction; it is a
direction, not a guarantee, and documentation and outputs must not present it
as achieved fact.
