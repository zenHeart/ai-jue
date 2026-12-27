# Delivery Plan

See [implementation status](implementation-status.md) for local tests and release evidence. Start each check with isolated homes and synthetic assets. Record package versions, inputs, expectations and observations.

## Equality contracts

For Canonical fixture `C`:

```text
normalize(read(write(C))) = normalize(C)
```

For target-native fixture `N`:

```text
normalize(read(write(read(N)))) = normalize(read(N))
```

Compare Canonical semantics, provenance, and portability—not irrelevant native
bytes. Valid unmanaged native fields survive same-target updates but never
enter cross-Agent comparison.

## Runtime usability

Logical equality does not prove target usability. Use headless native reading
or execution when available. Otherwise use an official parser, validate, list,
inspect, doctor, or real discovery path plus round-trip equality. Plugin,
Bundle, and other aggregate Artifacts must pass official load/inventory and at
least one real contained-capability discovery or invocation. File existence,
snapshot equality, or green unit tests alone are insufficient.

## Minimal exhaustive fixtures

Discover the current official surface from documentation, CLI help/schema, and
necessary read-only local probes. A fixture covers every supported Canonical
Capability, every native-only preservation class, every aggregate Artifact
kind, and empty/conflict/path/sensitive/unsupported failures. Combine fields
when one small fixture covers several behaviors. Fixtures are neutral,
low-sensitivity, deterministic, offline, and temporary-directory safe.

“Exhaustive” means the verified capability surface and boundaries, not a copy
of a large real asset repository.

## Candidate archives

With dependencies and build outputs already present, check source reads and initial capture offline from the repository root. Cover an empty source, a standalone `CLAUDE.md` and a conflicting `AGENTS.md` in fresh projects.

```bash
node node_modules/vitest/vitest.mjs run packages/ai-jue/test/contextual-assets.test.ts packages/ai-jue-adapter-claude/test/read.test.ts -t 'explicit whole-project sources|Claude Code Adapter read'
```

Compare `release-note.md` with the runtime packages affected by the change. If a fix requires both the CLI and Claude adapter, check both release versions, minimum versions in the base preset, editor extension pins and the lockfile. Verify the original text in the target with candidate archives and again with registry packages.

Run these commands at the repository root. Check the list of workspaces under `Candidate archives`. The guide test installs the archives in a temporary project and runs `npm ci`. Look for a `Verified name@version` line for each package. Both languages must contain the same steps. The sync test uses a local Git repository and three isolated homes. One publishes a new attachment, one keeps a conflicting edit and the third catches up after a failed fetch. Check the attachment in both target directories after recovery. The flags below also exercise timeout recovery and measure reads.

The online install and `npm ci` in the temporary project each have a 120-second limit. A timeout stops that step and fails the gate. Check npm registry connectivity and rerun the full gate.

```bash
npm ci
npm run build
npm test
npm run smoke-apply
node scripts/smoke-published-guides.js --candidate
node scripts/smoke-personal-sync.js --timeout --scale
npm run docs:build
```

Use the existing account to run `node scripts/smoke-personal-sync.js --native` and record inventory results separately. CI uses `--timeout --scale` for timeout recovery and read scope. Verify model responses against attachment markers as described in the [native runbook](claude-code-execution.md).

## Registry packages and three devices

Before uploading, the workflow checks local versions and npm install metadata for the whole batch. It skips versions already published. If a lookup fails or metadata is invalid, resolve the error before retrying. After a partial upload, verify the versions and provenance on npm first.

Pages starts alongside the release workflow. It allows about 20 minutes for release checks and npm propagation combined. The separate post-publish check allows about 10 minutes. Each version must appear in install metadata and its archive must be available. If Pages times out, keep the current site live. Verify the intended commit and packages, then rerun only the failed jobs.

1. After upload, a separate release job runs `node scripts/smoke-published-guides.js` to install the npm versions specified in each workspace’s `package.json`. Match each entry under `Registry packages` to a `Verified` line and check that the bilingual walkthrough passes. If it fails, check registry availability and logs before retrying the verification job. Verify digests and provenance separately.
2. Follow the homepage prompt twice in isolated directories on macOS, Windows and Linux. Check discovery from a different directory. Record Windows native shell and restricted tools separately.
3. Promote a project skill to user scope. Publish only authorized assets. Receive on another device and capture into a project. Check name collisions, differing attachments and local edits.
4. Enable native scheduling on all devices. Publish a new attachment with a random marker. Wait for automatic receipt. Invoke the skill in fresh Codex and Claude Code sessions and require six exact responses.
5. Disable and verify schedules, check unpublished edits and restore the environment. Remove temporary authorizations and test resources for this run. Retain sanitized evidence.

## Shared consumer file checks

Alongside Adapter round trips and single-output retirement, use `defineSharedConsumerSuite` from `ai-jue-core/testkit` for two project Adapters sharing a skill directory or a named MCP service. Supply the built CLI, absolute paths to both extensions, Adapter IDs and relative paths for the target and neighbor. The fixtures use `team.v1` and its neighbor `team.v2`.

Run `node node_modules/vitest/vitest.mjs run packages/ai-jue/test/asset-lifecycle.test.ts -t "shared consumer"`. After joint enrollment, unilateral updates must fail. Preview, check and rejection must leave the target unchanged. Confirming detachment allows the remaining Adapter to update only the selected item. The neighbor stays protected. Rejoining must invalidate the old approval. For named services, supply the JSON container key path as `serviceKeys` and compare the complete JSON semantics excluding the selected entry. A changed sibling field must fail even if its marker survives. Skill neighbors are compared byte-for-byte. A separate temporary project checks that confirmation cannot be reused across source or scope and that the departed consumer cannot remove the last consumer. Compare a digest of the entire synthetic directory, including runtime receipts, before and after refusal and read-only checks without exposing file contents in assertions. This checks neither native consumption nor retirement rights.

Detaching a shared consumer does not grant retirement rights. In a separate fixture, omit the selected item after joint enrollment and again after confirmed detachment. Require retirement preview to fail and preserve files, neighbors and receipts. The fixture digest also compares file and directory permission bits; run the chmod regression only on platforms with POSIX mode semantics. This is persistent-state evidence, not a substitute for fault-injected transaction rollback tests.

The CLI asset lifecycle tests inject a one-shot failure after a real signed receipt write for each jointly enrolled skill and named service. Require failure, restoration of the complete synthetic fixture digest and retry with the original confirmation; after success, the target bytes stay unchanged, only the selected consumer departs and repeated check is unchanged. Reuse `sharedFixtureDigest` from testkit. A preflight rejection alone is not rollback evidence.

## Capability matrix operation evidence

`npm run generate:matrix` runs real apply and check in isolated projects and generates both locales from Adapter declarations, observed fixture markers and operation results. In the write column, Observed means only that a matching file appeared; degraded output without a matching file is Omitted, and unsupported writes are Not applicable after rejection and explicit skip checks. Read, round trip, retirement, restoration and native consumption require separate observed evidence; until those results are connected they remain Unverified, never inferred from metadata or write evidence. The matrix contract runs negative rendering tests and regenerates and compares both managed regions in both locales; drift fails CI.

Read and round-trip evidence must come from the current equality test run. Match literal assertion-title suffixes including regex punctuation; verify selection of project/workspace fixtures and exclusion of unselected plugin, native confirmation and idempotency tests. Skipped, missing or duplicate required results still fail generation.

Retirement and restoration evidence comes from the seven existing `defineOutputLifecycleSuite` fixtures in a fresh `output-lifecycle.test.ts` run. Claude Code covers commands, named MCP services, agents, rules and hooks; WorkBuddy covers commands and named MCP services. Require the exact file and full assertion titles, mapping CLI aliases to Adapter IDs. Failed, skipped, missing or duplicate required results block generation. Mark only this fixture coverage, not other Adapters, shared-asset retirement rights or native consumption. Retain existing assertions and timeout budgets.

WorkBuddy reuses the default project contract in `defineAdapterContractSuite` with independent Canonical input and a read-only native fixture: project instructions, a Skill with an attachment and invocation restrictions, a named MCP service, a zero-change second write and preservation of unmanaged MCP neighbors. Run `npx vitest run packages/ai-jue-adapter-workbuddy/test/contract.test.ts` and then the matrix consistency check. Read and round-trip fixture evidence requires both equality assertions to pass in the current run. Existing conversion tests cover other capabilities; native consumption remains unverified.

## CI subprocess and concurrency verification

Linux CI runs the full suite excluding `adapter-matrix.test.ts`, then runs that file separately (including fresh matrix generation and bilingual drift assertions) in the same isolated TMPDIR. Check the enclosing Git worktree after both invocations. Both partitions must succeed with existing assertions and timeout budgets unchanged; local `npm test` still covers every file. Record each partition's elapsed time instead of counting duplicate matrix executions as additional coverage. Baseline 2026-12-27, candidate `9f397e5`: concurrent matrix 44.472 seconds, isolated matrix 31.925 seconds. These observations establish the timing difference and redundant execution, not the historical timeout cause. Check aggregate file/test/skip counts, enclosing-directory protection and both timings in subsequent CI; do not hide failures with retries or widen budgets.

Candidate `a0ecbda` passed CI on all three platforms: the other tests covered 104 files, 1213 passes and 4 skips (97.791s wall time); the matrix covered one file and five passes (38.721s). Aggregate coverage is unchanged. Next, record the phase, elapsed wall time and exit outcome for each matrix CLI invocation and both nested contract reports, without logging arguments, environment or child output. Exercise real Node child processes for success, nonzero exit and timeout, preserving the original result, and verify phase timings are visible in CI logs. Keep budgets, assertions, failure propagation and generated documentation unchanged; phase timing does not establish the historical timeout cause.

Candidate `a72e929` passed all three platforms. The seven lifecycle contracts took 42.552 seconds in the ordinary partition and the fresh full-file lifecycle report took 38.333 seconds inside the matrix (48.226 seconds total matrix test time). This establishes duplicated work, not the historical timeout cause. Linux CI excludes `output-lifecycle.test.ts` from the ordinary partition and runs it once through the matrix's fresh full-file report without a test-name filter; require all seven existing assertions and log actual pass/skip counts for the file. Verify that the ordinary partition, matrix partition and nested lifecycle report still total 105 files, 1218 passes and 4 skips (explain changes to test inventory). Local `npm test`, timeout budgets, failure propagation, isolation and bilingual drift checks remain unchanged.

Linux CI for candidate `948568c` actually covered 103 ordinary files, 1206 passes and 4 skips; the matrix covered one file and five passes; the nested lifecycle report covered one file, seven passes and zero skips. Total: 105 files, 1218 passes, 4 skips. The two partition wall times were 77.628s and 31.889s; the 33 cases in `asset-lifecycle.test.ts` took 74.874s (121.958s in the preceding candidate). Windows succeeded; macOS was cancelled with unavailable logs, so this is not a three-platform pass. Reuse the matrix timing mechanism in that file's direct CLI runner to aggregate observed preview/check/apply call counts, total and maximum wall time, and exit outcome counts, without recording arguments, paths, environment or child output or adding CLI invocations. Verify original success, nonzero exit and timeout results with real Node children. Calls inside the public testkit, temporary directory operations and other work are outside this summary; do not attribute the remainder to any particular cause or claim the historical timeout cause. Preserve all assertions, timeout budgets, temporary directories and CI failure gates.

Linux CI for candidate `b709582` covered 105 files, 1218 passes and 4 skips. Direct asset lifecycle CLI observations: apply 95 calls / 48.070s, preview 55 / 26.741s, check 31 / 16.743s; all 33 cases took 122.562s. Runner variation does not establish that the historical timeout is fixed. macOS was cancelled and logs were unavailable. Stop expanding nonessential performance instrumentation and move to 3.2.8 release candidate verification. Align the nine public packages, workspace dependencies, lockfile and installation documentation; execute the existing `npm run release-gate` on release PRs without weakening gates. Version preparation is not publication evidence; verify npm Registry, cross-platform CI, 3.2.7 upgrade, independent #155 combination and repository protection before merging.

For candidate `43c6338`, CI #431 passed on macOS and Windows; the Linux ordinary partition had 102 passing files, one failing file, 1205 passing tests, one failure and four skips. The current-release assertion in `docs-contract.test.ts` found the implementation-status page still referencing 3.2.7. Align both locales to the 3.2.8 candidate target, preserve the historical upgrade baseline and distinguish native/publication evidence. Keep the existing assertions and rerun full CI and release-gate; the matrix partition and subsequent gates did not run and cannot count as passing.

## 3.2.8 candidate upgrade and composition verification

On release-branch CI, verify the nine packages' 3.2.7 registry baseline and absence of the candidate versions. Install 3.2.7, generate a Skill and named MCP service in an isolated project, then install the nine candidate archives into that same project and run npm ci. Verify exact versions, unchanged managed files, unmanaged neighbor and MCP container bytes, and packaged testkit exports. This is separate from the fresh-project walkthrough. Registry failures, existing candidate versions or upgrade assertion failures block merging; reconcile already published packages instead of publishing twice.

Use a disposable independent Git clone in CI to combine the current PR candidate with pinned #155 commit b733b887e9fbc84ebdbf0e66045772462c681188, without committing or pushing; run npm ci and npm test. Conflicts or failures block merging. Changes to #155 require a new pin and verification. Composition verification does not replace the original candidate's full gate or native Agent verification.
