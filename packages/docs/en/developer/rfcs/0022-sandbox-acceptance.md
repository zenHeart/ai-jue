# RFC-0022 · Which checks can run in a Linux sandbox?

**Proposed** · [Discussion #58](https://github.com/zenHeart/ai-jue/issues/58) · [Delivery plan](../delivery-plan.md)

## Context and recommendation

A team changes a handoff rule. A maintainer can check the files Claude Code and Codex receive in a clean directory. On another computer, background delivery of an updated attachment and a fresh Agent reading it each require separate evidence.

Keep [GitHub Actions](https://github.com/zenHeart/ai-jue/blob/main/.github/workflows/ci.yml) and isolated directories. Compare the cost of identical Linux checks before adding a sandbox. Retain the [Adapter contract](../../architecture/adapter-standardization.md) and the asset boundaries in [RFC-0010](./0010-shared-assets-and-runtime.md). Only the choice of test environment is under review. Projects, presets, the CLI and release criteria stay unchanged. No migration is required.

## Alternatives

Checked the Cloudflare [sandbox documentation](https://developers.cloudflare.com/sandbox/), [container lifecycle](https://developers.cloudflare.com/containers/concepts/architecture/) and [Computer component status](https://github.com/cloudflare/computer/blob/main/packages/computer/README.md) on 2026-12-22.

| Option | Question | Constraint |
| --- | --- | --- |
| Linux job on Actions | Can three separate HOME directories on one runner reproduce the failure reliably? | Shared OS and filesystem |
| Cloudflare Sandboxes | Can running the same commands in a Linux container reduce waiting or cleanup time? | Default disks reset after sleep. Start each trial clean |
| `@cloudflare/computer` | Where files must survive between trials, does workspace recovery cost less than rebuilding? | Workspace and the SQLite filesystem are marked Stable. ContainerBackend is Experimental. Measure file recovery and process continuity separately |

## Reproducible baseline

Use a clean Linux test account. Record the commit, lockfile digest and exact versions of Node 22, npm and Git. Run `npm ci` and `npm run build` as in CI. Use the same cache policy on both sides and time each step.

```sh
npx --no-install vitest run packages/ai-jue-adapter-*/test packages/ai-jue/test/adapter-matrix.test.ts
node scripts/smoke-published-guides.js --candidate
node scripts/smoke-personal-sync.js --timeout --scale
```

1. Use the Adapter tests and `ai-jue-core/testkit` to check declared read and write scope. Use the [team preset](../../guide/creating-a-preset.md) to check output, degradation and rejection for instructions, rules, commands, skills with attachments, subagents, Hooks and MCP. Verify that preview leaves files untouched and `--check` passes after application. Inspect only the configuration of the placeholder service.
2. For a published version, run `node scripts/smoke-published-guides.js` separately. Record package versions and digests. Check clean installation, repeat application and discovery from a different directory. Count registry and candidate results separately.
3. The sync script uses a local Git source and three HOME directories. Check random attachment updates, conflicts, local edits, offline recovery and timeouts. The script substitutes system scheduler registration. Three separate containers require another experiment. First design and approve a temporary source for synthetic assets only. Isolate each home, cache and runtime state.
4. To evaluate recovery, write a random file and start a short process that logs only the trial marker. Record instance identity, file digest, process marker and timestamps before shutdown and after resumption. Report file restoration, automatic process restart and continuous execution separately. Mark insufficient evidence as unknown.

## Safety, acceptance and exit

Supply public source, public dependencies and synthetic data only. Exclude real home directories, authentication files, personal assets and sessions. Before deployment, separately approve resources, spending cap, expiry and cleanup owner. Stop on error or budget exhaustion. Verify disposal of instances, storage and temporary sources.

- Record commands, versions, queue, setup, execution and cleanup times, manual steps, failure reasons and actual charges per trial. Keep failures and retries. Compare success rate, median end-to-end time and total cost per success for matching inputs. Leave unknown costs blank.
- Keep [native acceptance](../claude-code-execution.md) separate. Record files, native inventory and model readback independently. Real environments still cover restricted Windows shells, interactive macOS sessions, desktop menus and [long-running schedules with six calls across three devices](https://github.com/zenHeart/ai-jue/issues/62).
- Consider a sandbox only with equivalent evidence, verified cleanup, no decrease in success rate and an agreed improvement in time or cost. Otherwise retain CI. To roll back, stop the experiment and reclaim test resources.

## Open questions

Which failures require separate containers or recovery between trials? What sample size, spending cap and minimum benefit justify the first comparison? Approve the design and resource provisioning separately.
