# RFC-0010 · Jue 3.0 shared assets and local runtime state

> [!WARNING]
> **Implementing**. Approved on 2026-12-15. See [implementation status](../implementation-status.md#jue-v3) for breaking changes and release evidence.

## Review summary

| Decision | Recommendation |
| --- | --- |
| Where does a team edit assets used by multiple Agents? | Keep project originals in `.agents/`, common instructions in root `AGENTS.md` and personal originals in `~/.agents/`. Maintain referenced Presets upstream. |
| Who can update a shared directory? | Authorize each asset by scope, source and target. Reusing a file grants neither control nor deletion rights. |
| Where does local state live? | Project and user each have a runtime directory named `.ai-jue` by default. Use `runtimeDir` for the project and `JUE_HOME` for the user. |
| What moves between machines? | Projects carry originals, configuration and pinned dependencies. Personal sync carries selected assets. Each device establishes its own local state. |
| How does 3.0 ship? | One cutover. Remove legacy parsers, fallbacks, dual writes and migration branches. Leave old user files in their owner's care. |

## Context

Claude and Grok Build both have a `review` skill. The bodies match but their checklists differ. Codex already uses the shared directory, which also contains a third-party skill. The user wants to share the review workflow with a team and use it on a second machine. Copying every native directory spreads private settings and conflicts. Treating every readable file as managed puts unrelated skills at risk.

Three cases from the 2.7.0 code and isolated fixtures should become regression tests before the refactor.

1. Compare same-name skills in Claude, Grok and the shared directory, including attachments.
2. Use the same skill as local source and Codex target. YAML ordering and trailing newlines alone can cause a selected-skill conflict. A full preview can schedule deletion of an undeclared sibling. Compare `selected-skills.ts` with Core's `directoryPerItem`.
3. Simulate loading the entire shared directory as local overrides with the existing directory loader. Previously generated v1 shadows upstream v2. The path alone cannot establish provenance.

## Goals and non-goals

Apply the [architecture principles](../../architecture/principles.md) and [asset management principles](../../architecture/asset-principles.md). Users describe a task through one skill named `jue`. Existing standard skills work directly. Maintain one source, adapt on demand and verify reconstruction. Explain sources, authority and conflicts.

Keep the [six concepts](../../architecture/index.md), `init`, `inspect` and `apply`. This proposal excludes a separate package manager, another asset manifest, a service that uploads history and new sync transports. LAN and cloud-drive options belong in [Issue #50](https://github.com/zenHeart/ai-jue/issues/50).

## Alternatives

| Approach | Trade-off |
| --- | --- |
| Keep an independent `.ai/` copy | Clear isolation, but each import creates another editable body. |
| Sync all of `.agents/` | Fewer directories, but third-party assets lose protection and old outputs can override Presets. |
| Centralize all state in the user home | Copies, worktrees and personal sync become hard to distinguish. Cleanup needs an extra project index. |
| **Share assets and scope local state** | Rebuild from existing layouts and dependencies, then verify ownership on update. Losing a baseline requires renewed consent. |

## Decision and prior contracts

Keep the [authorized roots from RFC-0003](0003-apply-scope-target-root.md) and [read boundaries from RFC-0009](0009-adapter-read-contract.md). Preserve [RFC-0008 registration](0008-extension-owned-capability-registry.md) and verify Extension identity using locked dependencies and the trusted registry. On acceptance, the following changes take effect for 3.0.

- Narrow [RFC-0005 pruning](0005-directory-per-item-prune.md). An Adapter identifying a directory provides a candidate. Deletion under a shared root also requires verifiable ownership, a complete baseline and authorization.
- [RFC-0006](0006-skill-same-runtime-collision.md) addresses same-name skills visible in several roots of one Agent. Check physical write authority separately. Native lookup priority grants no write permission.
- The rebuild requirements below replace the source checks in `ai-jue.lock`. Strict checks must work from a cold start.

## Contract

The three diagrams below show how to choose a maintenance location, compose inputs and receive personal updates.

Runtime state supplies evidence of previous writes. Only identified sources participate in composition. Another device can rebuild using shared sources and pinned dependencies alone.

### 1. Starting with a task

The site provides one installation prompt. Identify the OS and current Agent, check trusted installation sources and install missing user dependencies with consent. Preserve existing files on reinstall. Expose one skill named `jue` through the client's native invocation mechanism, such as `/jue` in slash-capable clients. The base Preset loads the necessary discovery, extraction, adaptation and sync steps on demand. Advanced users may choose Bash or PowerShell.

| Request | Minimum behavior |
| --- | --- |
| “What could I reuse?” | List only necessary metadata. Recommend one asset and a way to verify it. Ask for one demonstration if nothing qualifies. |
| “Extract a check from my recent work.” | With permission, bound local reads. Match this project and descendants first, then only attributable personal sessions if none match. Exclude other projects. Suggest a scope based on origin. |
| “Use it in Claude too.” | Adapt only the selected asset. Reuse compatible content. Ask before extending to other detected clients. |
| “Organize this project so I can switch machines.” | Compare native sources, confirm the team's editable copy and private exceptions, then rebuild from project inputs on the next machine. |

**Choosing a scope for session extraction.** Start after the user requests extraction and authorizes local access. Confirm the proposed scope before saving.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 14, "rankSpacing": 36, "padding": 8}}}%%
flowchart TD
    A["Filter sessions"] --> B{"Project match?"}
    B -->|Yes| C["Project scope"]
    B -->|No| D{"Personal match?"}
    D -->|Yes| E["User scope"]
    D -->|No| F["Ask for an example"]
    C --> G["Extract and compare"]
    E --> G
    G --> H["Confirm and save"]
```

### 2. Roots and runtime state

| Scope | Assets | Default runtime | Override |
| --- | --- | --- | --- |
| Project | `<project>/.agents/` | `<project>/.ai-jue/` | Relative `runtimeDir` in a trusted project `jue.config.js` |
| User | `~/.agents/` | `~/.ai-jue/` | Absolute `JUE_HOME` set by the user |

Use the explicitly selected workspace, otherwise the current Git worktree root, or the working directory outside Git. An explicit configuration path selects input. Writes remain confined to the authorized target. Starting in the home directory defaults to user scope. Each worktree owns its project state.

Resolve paths once per operation for discovery, capture, rendering, watch, sync and recovery. The installer, terminal and OS scheduler use the same user root. A scheduled job binds and rechecks both user identity and resolved runtime root after restart. Projects and Presets cannot redirect user state.

- **Shared assets** appear on demand. Use `skills/<id>/SKILL.md` and all attachments. Under the project asset root, `rules/`, `commands/`, `agents/`, `hooks/` and `mcp.json` are portable Jue inputs. Adapters confirm native support. Maintain shared instructions in root `AGENTS.md`.
- **Both runtime directories** hold ownership evidence, hashes, caches, staging, incomplete transactions and recovery copies as needed. User state also holds the installation, runtime dependencies, authorized sync bindings and remote checkout. Inventory and previews create no persistent state. Keep editable originals and unpublished changes outside runtime directories.
- **Exclusions** cover exact runtime paths and known generated outputs. Prefer the local exclude file resolved by Git and verify the result per worktree. Teams may commit a root-anchored `/.ai-jue/` rule or the configured equivalent. Preserve tracked files. Report mistakenly tracked state and originals hidden by broad rules. Use package allowlists.

### 3. Capture and composition

1. Trusted Adapters declare discovery locations. List names, types, scopes and paths first. Inventory never runs project scripts or loads unauthorized Extensions. Read selected bodies and attachments when content comparison is needed.
2. Read portable content into the Canonical DSL. Compare bodies, metadata, relative attachment paths and bytes. Preserve formatting equivalents. Preview complementary attachments and ask about different content at the same path. Keep private fields in their native target. Exclude credentials, machine paths and raw sessions from shared assets.
3. Confirm the destination before capture. A trial can convert directly. Offer a reverse comparison for user edits to generated files. Save accepted edits as independent sources or explicit project overrides. Promotion and capture between scopes copy selected content and preserve originals by default.
4. Apply one schema and the ordering below. Separate target environment from composition. Trace every effective field to its source.

From lowest to highest priority, apply recursive dependencies, ordered `presets`, explicit `capabilities` references, original project assets, user-authored root instructions and inline project fields. Resolve dependencies before each Preset and reject cycles. Merge objects by key, replace scalars and arrays with later values and append context in order. Explicit body overrides preserve untouched attachments. Resolve independent name collisions first. Automatically discovered personal skills are candidates only.

Use optional `jue.config.js` as the sole project configuration entry. Preset packages declare dependencies and references in npm `package.json#ai` and use the [Preset layout](../../reference/preset-manifest.md). Projects select Presets explicitly. Installing the starter skill on a machine does not inject a Preset into every project. Choose targets by explicit request, then project `targets`, then confirmed active Agent. Keep target-specific fields, authorization and runtime paths in the execution environment.

**From sources to native use.** The arrows show data flow. The rules above determine precedence. Local state helps check ownership and write permissions.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 14, "rankSpacing": 36, "padding": 8}}}%%
flowchart TD
    A["Imports"] --> D["Compose into Canonical DSL"]
    B["Presets"] --> D
    C["Project"] --> D
    D --> E["Adapter compares"]
    E -->|Ready| F["Reuse"]
    E -->|Changes| G["Core checks rights and state"]
    G -->|Approved| H["Apply changes"]
    G -->|Conflict| I["Keep both"]
    F --> J["Verify in a fresh session"]
    H --> J
```

### 4. Sources and outputs in the same directory

Associate scope, source, capability type and ID with each target and normalized path. Record the file set and hashes after a verified write. Records are local evidence only. Distinguish originals, direct reuse and authorized outputs.

- Preserve source bytes when a target can consume the original. If composition needs different content at the source path, block that item and offer a new name or an explicit source change. Never write a composed result over its input.
- Exclude generated v1 from local overrides. Compare upstream v2 against local v1. Without records, Git tracking and declarations provide clues only. Compare unknown files with the same ID and preserve them pending a choice.
- Each Adapter reports visible roots. Coalesce equivalent writes from different Adapters to the same physical path. Block divergent writes. Report ambiguity across discovery roots separately.

| Situation | Action |
| --- | --- |
| First authorized receive, missing target | Create and record the source and baseline after verification |
| Existing content matches | Skip and preserve ownership. Require separate consent to take control |
| Different content without a trusted baseline | Preserve and offer comparison, renaming, merging or explicit adoption |
| Managed, local matches baseline and source changed | Update affected files only |
| Managed, local changed and source matches baseline | Preserve edits or deletions, pending a choice to publish or restore |
| Both changed | Advance the baseline for identical results. Preserve both versions on conflict |
| Source removed | Delete only with explicit deletion authority, verified ownership, unchanged contents including attachments and no extra files |

Preview, check and apply share one change calculation. Recheck paths, file sets and hashes immediately before writing. Invalidate affected changes on drift. Reuse Core's atomic execution and recovery. Keep an explicit multi-target apply atomic across the batch. Background receive groups each independent asset with its dependencies. Preserve pending versions on conflict and advance the overall successful revision only once all selected items succeed.

### 5. Rebuilding and receiving changes

**Use project Git for projects.** Commit originals, root instructions, configuration and necessary dependency declarations and locks. Start from a clean checkout on the second machine, identify local Agents, preview targets, adapt with consent and verify. Keep generation records, backups and private settings local.

**Use an authorized private repository for personal assets.** Select assets, targets and transfer direction. Store only approved assets and essential declarations. After A publishes, B resolves a trusted revision in isolation and applies selected items individually. Capturing them in B's project requires separate consent. Publish local edits only on request.

For example, A copies the project's `review` skill into personal scope and confirms publication. B has a skill with the same name and body but a different `references/checklist.md`. The first receive compares only the selected skill and its attachments, preserves B's original and stages the remote version. The user can compare the checklists and merge them or save a separate copy. Automatic updates to a merged result require an explicit choice of source and scope of authority.

Background receive recovers interrupted transactions first, then compares the remote revision and local authorization, targets and generator inputs. Exit early if nothing changed and nothing is pending. Follow dependencies to find affected targets and read only their bodies and attachments. Recompute the affected set after configuration, lock or generator changes. Check local changes on explicit diagnostics or before publication. Persist conflicts per item for retry and report partial outcomes.

**Personal sync from A to B.** Each scheduled run recovers pending transactions first. B can publish selected changes back through the same process with the roles reversed.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 14, "rankSpacing": 36, "padding": 8}}}%%
flowchart TD
    A["A copies to user scope"] --> B["Publish privately"]
    B --> C["B checks for changes"]
    C -->|None| D["Skip reads"]
    C -->|Pending| E["Compare"]
    E -->|Blocked| F["Keep both"]
    E -->|Safe| G["Reuse or update"]
    G --> H["Verify and record"]
    H -->|Confirm| I["Copy to project"]
```

**Strict rebuilds** require the following evidence. If required evidence is missing, `--frozen` exits before writing and identifies the source.

| Input | Rebuild requirement |
| --- | --- |
| Project and `file:` | Tracked content in the same commit. Capture outside paths first or use a pinnable source |
| npm Presets, Adapters, Extensions and packaged capabilities | Package manager declarations, native lock and integrity checks. Verify resolved versions and Extension registration |
| GitHub and archives | Full commit ID for Git sources and integrity digests where archives require them. Confirm pinning floating references in configuration |
| Toolchain | Check Jue and target Adapter versions and rendering options. Report differences that prevent reproduction |

### 6. Security, relocation and recovery

- Require project-relative `runtimeDir` and user-selected absolute `JUE_HOME`. Check real paths and existing ancestors. Reject traversal, link escapes, the scope root itself and overlaps with Git metadata, assets, native targets or the other runtime. Refuse initialization or cleanup of nonempty directories without trusted ownership, including an `.ai/` directory containing old assets.
- Local state alone cannot authorize a write. A repository-supplied record, digest match or same-name path cannot confer control. Preserve originals on fresh checkout, corruption or state loss. Establish a new trusted baseline. Pause unattended writes when authority is uncertain.
- Treat paths and pending operations in project state as external input. Verify the current worktree, target root, user authorization and original file hashes before recovery. Inventory uses declarative discovery metadata. Check workspace trust before evaluating executable project configuration.
- Before relocating state, stop and verify existing jobs, complete or recover pending operations, validate the destination and rebind the installation and scheduler. Retain prior state until success and restore the old binding on failure. Uninstall unregisters jobs first and protects original work, unpublished edits and pending recovery records.
- Use native authentication and scheduling. Downloads, script execution, Hook activation, broader permissions and initial publication require explicit authorization. Exclude tokens, sessions, device configuration and logs from shared repositories. Pause affected background work on new execution capabilities or a change of trust.

## Compatibility and migration boundary

**3.0 ships without legacy compatibility logic.** Rebuild this repository's configuration, examples, fixtures and callers against the new contract and remove the old implementation in the same change. Users keep their old files and prepare separate projects and sync sources under the new conventions. Release instructions must document breaking changes and backup requirements.

| Remove | Sole behavior after cutover |
| --- | --- |
| Asset readers and writers for `.ai/`, `.jue/` and `~/.ai-jue/.ai/` | Use `.agents/` for shared assets. An explicitly chosen `.ai` name follows runtime rules only |
| `ai.config.*`, RC files, project package-field discovery, singular `preset` and Preset metadata aliases | Optional project `jue.config.js` with `presets`. Preset packages read only `package.json#ai` |
| `ai-jue.lock` and old validation and refresh branches | Use native evidence from the strict rebuild table |
| Previous skill entry, historical subcommands and independent directory scans | One `jue` entry, three core commands and common Adapter discovery rules |
| Old sync layout, path allowlists, device-state parser and scheduler launcher | Require the new contract and separately authorized bindings. Reject incompatible remotes and unknown state |

Exclude automatic legacy detection, compatibility flags, aliases, fallback reads, dual writes, built-in migration and silent rewrites. Keep historical decisions in version history and RFCs. Removing old repository code does not authorize deleting user files. Roll back with the previous release and preserved data copies. Keep writable sync sources separate across versions.

If the default runtime directory is occupied and ownership is uncertain, stop writes there and offer a fresh location. Users can set `JUE_HOME` to an empty directory. Disable previous jobs through the original tool before cutover and verify that each target has only one writer. A fresh installation leaves unknown jobs alone.

## Implementation order after approval

| Step | Scope | Exit condition |
| --- | --- | --- |
| 1 | Reproduce the counterexamples. Unify path resolution, discovery and ownership checks | Shared-root collision protection, native reuse and reconstruction without state pass |
| 2 | Consolidate resolution, capture, adaptation, watch and dependency verification | Equivalent directory, configuration and Preset inputs yield equivalent results. Retire old callers and branches together |
| 3 | Unify personal sync, project rebuild, transactions and schedulers | Conflict isolation, permission changes, interruption recovery and incremental reads pass |
| 4 | Installer, base Preset and repository self-hosting | Install and use the single skill from scratch. Bootstrap a clean checkout independently |
| 5 | Bilingual guides, READMEs, Reference, implementation status and release verification | Remove old paths and commands from current runnable material. Record candidate and published results separately |

## Acceptance criteria

These cases are pending. Record inputs, expected and actual results. Report files, native discovery and invocation separately.

| Case | Required observation |
| --- | --- |
| Install, reinstall and switch directories | A new user pastes only the site prompt. Missing dependencies are installed with permission, reinstall preserves files and another project can invoke `jue` |
| Discover and capture | Same-name skills from three Agents are visible. Different attachments with identical bodies are identified. Authorized history searches exclude unrelated projects |
| Compose and upgrade | Stale v1 cannot mask v2. Body overrides preserve attachments. Identical source and target require no rewrite. Unrelated bytes and modification times stay unchanged |
| Cold start and lost baseline | Clear test caches or rebuild a clean checkout. Preserve originals. Unknown same-name files stay outside management. Old paths, forged records, symlinks and traversal cause no destructive writes |
| Incremental receive | With 1,000 local skills, 100 managed and one independent update, trace file access. An unchanged run reads no skill bodies. One update reads only related targets and attachments. A separate conflict survives retry |
| Relocate and uninstall | Test default and custom roots. Recover interruptions, remove old jobs, exclude state from Git and packages and keep originals usable |
| Single implementation | Check source, build output and installation against the removal table. Legacy-only inputs load no old assets and execute no old configuration. Original files remain intact |
| Three real devices | Across macOS, Windows and Linux, promote project assets, receive on another device, sync personal assets and capture back into a project. Publish a random attachment and await native schedules without manual pulls. Six fresh Codex and Claude Code sessions must match exactly. Report Windows native shell and restricted tools separately |
| Release and cleanup | Check both tutorials, self-hosting, package contents and provenance. Restore temporary permissions, schedules and environments. Retain redacted results and flag every unconfirmed item |

## Accepted defaults

Keep the local copy on remote deletion unless the user separately authorizes deletion. Start frozen installation acceptance with npm. Add other package managers after the same cold-start checks pass.
