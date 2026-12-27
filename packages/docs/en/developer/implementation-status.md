# Implementation status

## Jue 3.2 {#jue-v3}

The 3.2.8 candidate verification targets `ai-jue@3.2.8` and `ai-jue-core@3.2.8`; 3.2.7 is the historical upgrade baseline. Verify publication evidence separately. Verify retained skill copies and direct conversion ownership with `asset-lifecycle.test.ts`. Test empty plans, changed values and rollback after failed Extension readback. Keep native invocation results separate.

[RFC-0010](./rfcs/0010-shared-assets-and-runtime.md) defines the asset ownership and runtime boundaries for the current release line. Use an independent runtime and sync source, establish the [project configuration](../reference/project-config.md) and permissions, and retain original data for rollback.

| Action | Implementation and evidence |
| --- | --- |
| Inventory and capture | `jue inspect --assets` reads names and locations. `jue init --from` captures selected assets. See `contextual-assets.test.ts` |
| Compose and reuse | `jue apply` combines presets, directories and configuration. Flat skill layouts check local baselines. See `resolver.ts`, `ownership.ts` and `scripts/smoke-apply.js` |
| Frozen restore | Git inputs, npm declarations and lock, archive integrity. See `frozen.ts` and `capability-resolver.test.ts` |
| Personal sync | `scripts/smoke-personal-sync.js` uses local Git and three isolated homes to check publication, conflicts and offline recovery. Native schedulers and Agent invocation require separate validation |

## Renames and recovery

3.2.7 adds [per-asset deregistration](../guide/local-preset-development.md#detach) and a [support matrix](../agents/index.md#matrix) verified by `adapter-matrix.test.ts`.

3.2.6 adds [confirmed retirement and recovery](../reference/cli/workflow.md#output-moves) for mapped files and JSON fields. Verify the installed CLI with `defineOutputLifecycleSuite`.

3.2.5 records shared skill consumers, retains omitted flat Markdown files and checks JSON field ownership. It supports confirmed retirement and restoration for dedicated skill directories. Joint plans check unchanged full files and Markdown blocks. See [ownership checks](../reference/cli/workflow.md#copy-ownership).

CLI 3.2.3 reports [retained skill directories](../guide/local-preset-development.md#retained-skills) separately from drift. `asset-lifecycle.test.ts` covers alias changes, provider replacements and locally edited files. `user-scope.test.ts` covers Antigravity project and user directories. A missing managed attachment still blocks updates.

On 2026-12-23, Agy CLI 1.6.2 passed strict validation for both plugin builds. Installation from the reused directory exposed both names. A new empty output directory exposed only the new name. [Check the plugin list and desktop menu separately](../agents/antigravity.md). Desktop discovery remains unverified.

## Candidate coverage

The [delivery plan](delivery-plan.md) uses `--candidate` to pack this checkout and verify the base preset, selective capture, composition, attachment refresh and frozen rebuilds. Installer checks use existing Node and local candidate packages for repeat installation and cross-directory access. Provisioning missing tools requires a clean system.

The sync test uses `--scale` with 100 managed skills among 1,000 Codex skills. An unchanged revision reads zero target bodies or attachments. A single attachment update reads only the affected Codex and Claude skill files. Git and dependency checks are separate. The `--native` check covers discovery in fresh processes. Record model invocations separately.

The scheduler test replaces OS registration and runs the real receiver. It checks lock contention, a random attachment on both targets and stale job rejection. `personal-sync-schedule.test.ts` simulates failed registration verification and cleanup on all three platforms.

On 2026-12-15, isolated Windows, macOS and Linux homes used five 3.0.0 candidate packages with Node.js, dependencies and a new device key provisioned in advance. macOS omitted optional dependencies. Windows used native PowerShell with `-SessionOnly`. Each system ran two installs for each of Codex and Claude Code, checked the skill name and six reference files per target, then verified the version and asset inventory from another directory. All three temporary homes were removed. Restricted read-only tools, live prompt setup, native background delivery and model calls require separate checks.

## Extensibility review

Declare Adapters and discovery locations through the [Extension API](../reference/extension-api.md). Verify package resolution, output, native discovery and fresh-session invocation independently.

## Candidate device checks

On 2026-12-25, the 3.2.2 inventory probe ran twice per system on Windows, macOS and Linux. Codex 0.179.0 and Claude Code 2.1.353 found the synthetic user skill on each run. Both attachments matched on disk. On Windows, `cmd.exe` passed 24/24 in both an ordinary terminal and the Codex sandbox, across three batches of eight. For `powershell.exe`, the ordinary terminal passed 24/24 and the sandbox passed 0/24. Every sandbox attempt returned `0xC0000142`. One additional check each for `pwsh.exe` and `node.exe --version` succeeded outside the sandbox and returned the same error inside it. These probes ran without Jue. Workflows that launch Node through this sandbox remain unverified. See [Windows](https://github.com/zenHeart/ai-jue/issues/60) and [macOS](https://github.com/zenHeart/ai-jue/issues/61) for the remaining invocation checks.

VS Code 1.151.1 loaded the private extension 0.0.15 in an isolated development host. Cancelling setup left the device disconnected. An update reached both targets. A subsequent conflict preserved the local Claude copy and updated Codex. On 2026-12-25, a test profile trusted only the temporary sample folder. After Initialize ran from the [Command Palette](https://github.com/zenHeart/ai-jue/issues/64), Check exited with 3 to indicate pending changes. After Apply, Check exited with 0. After a second Apply and reopening the workspace, Check still exited with 0. The untrusted control workspace started no tasks and wrote no files.

## Remaining checks

The [roadmap](./roadmap.md) tracks [scheduled updates on three systems and six fresh sessions](https://github.com/zenHeart/ai-jue/issues/62) separately from the [Grok Build 2.x interactive menu](https://github.com/zenHeart/ai-jue/issues/63). For each scheduled update, compare the commit and both attachments. For each session, also verify the skill invocation event, the attachment path read and the exact response.

On 2026-12-23, the npm registry metadata was checked for the published versions, tarball URLs and SLSA provenance of `ai-jue@3.2.1`, `ai-jue-core@3.2.0`, `jue-preset-base@3.2.0` and all six Adapters. This package evidence does not replace the three-device scheduling and model-call checks.
