# jue-preset-base Specification

> Status: Draft
> Version: 3.2.3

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

The preset also includes `optimize` and `security`, for a performance review and a security review. The nine directory names are the Canonical command IDs. Compare the output of `jue apply --dry-run` with your [target Adapter](../guide/agent-quickstarts.md).

### 3.3 One public skill

`skills/jue/SKILL.md` routes requests to instructions for extraction, reuse, preset authoring and sync in `references/`. Each workflow requires a preview, an appropriate grant and fresh-session verification.
