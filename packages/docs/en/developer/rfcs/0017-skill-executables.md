# RFC-0017 · Who installs the command-line tools a skill needs?

> Proposed · Dependency checks and installation policy await review.
> Related to [Issue #42](https://github.com/zenHeart/ai-jue/issues/42) and the [original proposal #43](https://github.com/zenHeart/ai-jue/pull/43).

## Context

A team skill calls a tool that works in the author's project. A colleague installs the skill at user scope and opens another project. The command is missing. The colleague needs to know which dependency is missing, which version works, who can install it and how to keep working if an update fails.

### Reproduction and limits

On 2026-12-22 we ran this isolated comparison on macOS arm64 with Node 22.21.1, npm 10.9.4 and [Jue 3.1.7 source](https://github.com/zenHeart/ai-jue/tree/9676912d31df4343e1cb16f00901ebd2bcf5c1b4).

1. Create a local npm preset with a script at `skills/stamp/scripts/proof.cjs` and a package `bin` entry. Both print the same test marker. Pack version 1.0.0, change the marker and pack 1.0.1. Install each in turn offline with lifecycle scripts disabled.
2. Apply each version to Codex and Claude Code at project and user scope. Preview left the original files intact. `apply --check` returned 3 before writing and 0 afterwards. From an unrelated empty directory, Node returned the current marker for all four absolute script paths.
3. The absolute path under the project's `node_modules/.bin` also returned the marker. The bare command was unavailable in the empty directory. With the project entry temporarily moved aside, checks still returned 0 at both scopes. Restore the entry after the test.

This verifies attachment delivery and direct process execution. Native tool selection, permission and invocation each need separate evidence.

## Goals and non-goals

Identify missing dependencies before distributing a skill, preserve reuse across projects and devices, and show users where each authorized change will write. Keep the [six concepts](../../architecture/index.md) and three core commands. Existing systems retain responsibility for platform packages, credentials and execution permissions.

## Alternatives

| Approach | Use and trade-off |
| --- | --- |
| Bundle a script with the skill | Suitable for self-contained scripts. The target needs the interpreter. Resolve attachments relative to the skill. |
| Use npm dependencies and the project lock | Reproducible in the team project. Check the actual resolution path again in another project or on a new device. |
| Register a namespaced tool requirement in an Extension | Reuses validation and merging. First show how targets convey the invocation and define how to handle missing tools. |
| Add a built-in `cli` type and install during apply | Requires platform artifacts, installation authority, collision handling, updates and removal. The original proposal's number belongs to [Hermes scheduling](0007-hermes-cron-capability.md). Follow [RFC-0010](0010-shared-assets-and-runtime.md) for sources and removal. |

## Proposed decision

Prefer attachments and existing project dependencies. Review read-only checks first for independently versioned tools. If two independent use cases require the same declaration, evaluate Extension registration under [RFC-0008](0008-extension-owned-capability-registry.md). Vote on installation authority separately. This proposal preserves the built-in type set and current runtime behavior.

## Proposed contract

- **Selection and ownership.** Check only selected skills that declare required tools. Identify the skill, package, entry, version, platform and scope. Combine identical requirements for a target. Show both sources and block affected writes when presets require incompatible versions.
- **Preview and checks.** Preview lists missing dependencies, resolution paths and next actions. Check the dependency lock, resolved package and entry. Return a nonzero result if required evidence is missing. Frozen rebuilds also require immutable sources and integrity evidence. Checks must avoid invoking tools or fetching missing packages. File checks alone leave execution unconfirmed.
- **Scope.** Resolve project dependencies from the consuming project. Report project restrictions on user skills. When testing another project, exclude the original project's paths as evidence of user-wide availability. Transfer only authorized sources and version requirements. Resolve them again on each device.
- **If installation is later approved.** Show source, platform artifact, destination, changes and recovery before requesting separate consent. The host coordinates installation with isolated project and user locations. Adapters describe how a target invokes the tool. Loaders, previews, background receivers and skill discovery have no installation authority.

## Safety and recovery

Preserve existing tools of the same name. Stop for unpinned sources, incompatible platforms or paths outside the authorized root. Installation consent excludes lifecycle scripts, global PATH edits, privilege elevation and model calls. If an update fails, keep the previous tool and skill. Clean up only verified temporary files created by this operation. When a reference disappears, report the impact first. Removal requires verified ownership, a complete baseline, a check for other consumers and explicit authorization.

## Compatibility and migration

Existing presets, scripts and project dependencies continue to work as before. Verify the existing sources and destinations before opting into a tool requirement. Publishers should set a minimum compatible version when older clients cannot interpret a requirement. To roll back, restore the previous preset and dependency lock and verify invocation at both scopes.

## Acceptance criteria

1. Test two independent presets, two Agents and both scopes. Cover same-name version conflicts, missing entries, platform mismatches and offline rebuilds. Record the evidence and verify that preview and check never invoke the tool.
2. In empty directories on macOS, Linux and Windows, verify attachment delivery, entry resolution and native invocation separately. In a new session, have the authorized tool return a random marker omitted from the prompt. Verify the actual path and version.
3. If installation is approved, also test refusal, repeat runs, interrupted upgrades, shared dependencies, offline recovery and rollback. Preserve user originals and unselected skills.

## Open questions

- Should the first step cover read-only project checks and leave user tools to existing package management?
- Which two real use cases justify a shared declaration? Should a missing requirement block the entire apply or only the affected targets?
- If installation is approved, which sources and platforms qualify first? Who may update or remove tools shared across projects?
