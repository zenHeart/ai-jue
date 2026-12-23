# jue-preset-base Specification

> Status: Draft
> Version: 4.0.0

## 1. Positioning

`jue-preset-base` provides one English skill, `jue`, for discovering, capturing, composing, adapting and sharing assets. The npm package includes dependencies on the CLI and the Claude Code and Codex Adapters.

## 2. Canonical structure

```text
packages/jue-preset-base/
├── AGENTS.md
├── commands/<command-id>/prompt.md
├── skills/jue/SKILL.md
├── skills/jue/references/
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

### 3.3 One public skill

`skills/jue/SKILL.md` and its English variant route requests to instructions for extraction, reuse, preset authoring and sync in `references/`. Each workflow requires a preview, an appropriate grant and fresh-session verification.

### 3.4 Extension commands

`optimize` and `security` may be distributed as ordinary commands without
changing the Canonical Capability set.

### 3.5 Commit suggestions

Commit types are output suggestions, not Capabilities or side effects. The user
always decides whether to commit.

## 4. Quality target

The `review` command targets zero-edit output as a quality direction; it is a
direction, not a guarantee, and documentation and outputs must not present it
as achieved fact.
