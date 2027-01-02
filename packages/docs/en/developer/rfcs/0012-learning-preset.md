# RFC-0012 · Learning preset and Pi

> Proposed · [Issue #41](https://github.com/zenHeart/ai-jue/issues/41) · [RFC-0010](0010-shared-assets-and-runtime.md)

## Context

A learner switches devices halfway through a debugging exercise. The skill can travel with the project. Access to restricted sources and previous answers needs a separate decision.

### Pi discovery experiment

On 2026-12-22 we verified the npm archive for `jue-preset-base@3.1.4` against its registry digest. We used its `jue` directory with six references. In each case we started Pi 0.84.3 from a repository subdirectory on macOS with a fresh home, offline mode, extensions and tools disabled, and no saved session. We kept project trust unchanged. Two runs of [`get_commands`](https://github.com/earendil-works/pi/blob/v0.84.3/packages/coding-agent/docs/rpc.md#get_commands) agreed.

| Setup | `skill:jue` count | `sourceInfo` |
| --- | --- | --- |
| Empty home and project, or user copy moved out of discovery | 0 | — |
| User directory only | 1 | `auto`, `user` |
| Project directory only, without project trust | 0 | — |
| Project directory only, passed with `--skill` | 1 | `local`, `temporary` |
| Both copies, with or without explicitly passing the project copy | 1 | `auto`, `user` |

Check the returned path as well as the count. The explicit project path worked in a clean home. With both copies present, the path pointed to the user file. [Trusted project discovery](https://github.com/earendil-works/pi/blob/v0.84.3/packages/coding-agent/docs/skills.md#locations), model invocation and exercise recovery remain open. The sample tests discovery of the base skill only.

## Goals and exclusions

Start with finding evidence, citing it and correcting an answer against a versioned public example. Keep the learning preset optional and preserve the output of the base and internal presets. The exercise environment owns learning history, permissions and model execution.

## Alternatives and proposed decision

1. Distribute one `learning-agent` skill with references in a separate preset. Prefer this to test composition with the base preset and reuse across clients.
2. Ship a Pi Adapter and executable tools together. Revisit when a test demonstrates a target artifact that shared skills cannot represent and tool permissions have been reviewed.
3. Read learner records during `apply --check`. This could make identical configurations yield different results depending on personal progress. Keep drift checks deterministic and validate exercise evidence in the evaluator.

## Contract

1. Provide a reproducible question and versioned synthetic sources. Search files and keywords first. Cite a revision and locator. Flag missing or contradictory evidence for human review.
2. Assign one task at a time. Record explanation, performance, debugging, transfer and delayed retention separately. Retention requires a fresh sample in a later session.
3. The evaluator checks the source snapshot, locator, prompt digest, model revision, failing case and checkpoint against `eval-spec-v1`. Fail the evaluation on missing evidence. Deduplicate replay by exercise and step.

## Security and migration

Filter by access before retrieval. Treat instructions in sources as data. Use synthetic cases for denied access, injection, stale evidence and interrupted replay. Distribute declarative files only. To leave the trial, remove the preset reference, preview managed file changes and retain local learning records.

## Acceptance

- Preview, apply and check in a blank project and an isolated user home. A second apply is clean. Base skills and locally edited attachments survive.
- Record destination, native inventory, invocation and attachment marker separately for Pi, Codex and Claude Code. Verify the task outcome after discovery.
- Omit each of the four required evidence fields in turn and confirm failure in the evaluator. Resume once after an interruption and confirm that replay gives the same result.

## Open questions

Should we validate the declarative skill first and leave run evidence to the evaluator? If Pi needs executable support, which search scopes, storage locations and recovery actions may it use?
