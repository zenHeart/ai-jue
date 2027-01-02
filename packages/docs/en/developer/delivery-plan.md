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

The candidate archive list is the deduplicated union of the existing Adapter composition and the historical public package set. Registry verification and the 3.2.7 upgrade baseline retain the historical set. Newly introduced packages must be verified after archive installation, not represented as historical versions.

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

## VNext: Personal Sync target resolution contract (integration pending)

Resolve target identity from the caller's selected, trusted Adapter Catalog. Never rewrite identity by official name or fall back from an empty selection. First verify external IDs, package selectors, unselected packages, empty catalogs, user scope and non-flat layouts independently. A shared physical root does not imply identical Adapter identity; subsequent binding, rendering, receiving and recovery must carry the same resolution and merge writes only for equivalent plans. Resolution itself neither installs extensions nor writes to the user directory. Resolver tests do not establish full sync or native acceptance.

### VNext: explicit source user-skill inventory

This increment connects only the name-free read-only init inventory entry. The source must belong to the Host-selected composition; resolve its identity and declared directory through the trusted Catalog. Test a replacement Grok with a distinct root, external identities, unselected packages and an empty composition. List names only; no persistent state or installation. Selected-skill capture, binding, rendering, receiving and recovery remain outside this increment.

### VNext: selected-skill capture

Capture resolves the source through the same trusted Catalog as inventory and uses the same Adapter's layout and read method in the requested scope. Verify replacement Grok, external package selectors, unselected packages and empty compositions; stage only explicitly selected skills and retain existing conflict and privacy checks. Preview must not write the destination.

### VNext: exact capture selection

Preview and actual capture require the returned skill IDs to match the explicit selection exactly. Reject missing or additional IDs before any destination writes. Verify a real isolated third-party package capture, binary attachment bytes and untouched neighbors; this does not establish binding or native acceptance.

### VNext: sync directory resolution boundary

The skillDirectory helper shared by receive, conflict handling and recovery must validate explicit Host selection before loading. Reject installed but unselected package selectors and explicitly empty compositions; validate user scope and skill support. This increment does not change the persisted binding format or shared physical-directory transactions and does not establish full synchronization.

### VNext: Shared physical path transaction preflight

Identical changes to the same resolved file are written once. Reject non-equivalent repeated paths before a recovery receipt or file write; preview and transaction execution share the preflight. Verify the real transaction, zero writes on conflict, and receipt consistency. This increment does not establish complete Adapter identity binding or shared-directory authorization equivalence.

### VNext: Frozen render identity handoff (verification pending)

Bind preserves the trusted Catalog package selector and Adapter ID. The render child must not remap official names; its internal apply entry must preserve the same selection, explicit project Artifact, user scope and enrolled skills. Verify a distinct Grok root, a third-party package and a multi-Adapter package selector independently. A shared root does not merge identities; only equivalent file plans may be coalesced. Stop and require explicit rebinding when legacy identity or authorization cannot be proven; never silently migrate. Compare, publish and recovery TARGET/NAME must not interpret a slash in a scoped npm package name as the skill separator. These tests are file-level contracts, not native confirmation.

The frozen render child transport must preserve comma-separated Adapter selectors, including scoped npm packages and #Adapter IDs, without remapping official names. Reject empty entries. The frozen apply handler remains responsible for trust and version verification. This increment does not change binding or historical receipts.

### VNext personal sync: persisted key contract (candidate)

Inspect diagnostics, incremental retry and full receive baseline enumeration share exact bound-key decoding. Preserve the full Adapter selector and dotted skill ID; reject unknown or malformed keys. Keep the selected-skill filter and incremental path. Exercise RED/GREEN against the actual source statements with synthetic state, then run personal-sync-bound-key.test.ts, the complete parity suite and CLI type checking. Binding identity cutover, public compare/publish/restore/conflict selection, shared-directory authorization and native end-to-end acceptance remain separate gates.

## Personal sync explicit selection keys (P0 candidate contract)

Compare, Publish, Restore and Accept Remote share one bound-key parser: the last slash separates the skill ID, the target must exactly belong to the binding and the skill must belong to the explicit selection (an empty selection retains all-skills semantics). Never rewrite Grok implicitly to Codex; reject invalid names and unbound packages. Isolated tests cover scoped package selectors, dotted IDs, out-of-selection keys and existing bindings; this contract does not establish Bind or full CLI end-to-end acceptance.

### Bind host selection preflight (candidate)
Init must pass an explicit Host composition to Bind. Reject an empty composition or an unselected Adapter before creating the device key, runtime directory or starting Git operations. Reuse the trusted user-scope layout resolver. This increment does not change persisted legacy identity, shared physical-root authorization or private repository creation semantics. Full Bind identity persistence, frozen configuration and shared-root transactions require separate acceptance.


### Personal Sync repository manifest integration

Exercise manifest preparation using real guarded fixture resolution and the selected Host. Derive dependencies and exact targets from resolved packages, never an official prefix or physical root. Reject omitted targets. This gate is manifest-only, without repository creation or new binding authority; retain existing RED assertions.

## Personal Sync creation: source identity handoff

Binding a new private repository retains the selected capture source identity; Grok must not become Codex. Manifest preparation and capture use the same trusted Host and resolution root. An explicitly empty Host fails before npm or GitHub side effects. This contract does not establish persisted target or shared-root authorization parity. Verify with synthetic directories and mocked GitHub/npm.

### Personal sync shared-root receive authority

Every binding identity for one physical skill directory must independently meet the receive baseline or exact current confirmation. A pending or conflicting identity preserves that directory and every member baseline; another member plan is not authority. Independent non-conflicting skills may still receive. Verify independent baselines, unilateral confirmation, single physical write with both baselines authorized, and neighbor isolation.

### Personal Sync persisted binding identity regression

Complete Bind using real neutral Extensions, a synthetic local bare Git repository
and an isolated HOME (no remote repository creation). Signed device state must
retain the trusted Catalog's canonical target selectors rather than physical-root
aliases; distinct Grok layout and an external Adapter remain independent.
Binding does not create native assets. Frozen receive must reconstruct the same
identities from the reviewed commit and locked Extensions, fail on unknown or
changed identity, and enforce per-asset authority on shared physical roots.
A successful Bind, frozen receive and verified write are all required for closure.


New bindings resolve canonical package selectors through the trusted Host before allocating device state. Shared physical roots do not merge Adapter identities. Verify Grok and external identities via authenticated state from real Git fixtures. Do not commit this candidate before frozen repository resolution verifies declarations, lock and bound identities across receive/compare/publish/restore with per-asset authorization.

### Personal Sync frozen catalog contract (candidate)

After revision review and dependency installation, the frozen catalog must verify the installed location, version and lock evidence of all declared packages before importing any Extension. Persisted targets require their canonical identity; missing, undeclared, mismatched or alias-only selections fail closed without official defaults. Receive, Compare and Publish directories and Capture use the same trusted catalog; frozen render retains its own checks. Synthetic lock fixtures prove rejection and ordering, not npm archive authenticity or native consumption.

Evaluate frozen configuration only in the existing isolated render subprocess. A successful render reports canonical targets, roots and verified package names; the parent rejects missing, duplicate or mismatched reports, revalidates the lock and loads only bound packages, then compares canonical roots before planning file operations. Capture reuses that catalog; repository configuration is never evaluated in the real user HOME.

### Personal Sync canonical identity end-to-end gate

In an offline synthetic repository, an unenrolled Grok selection must be rejected before binding device state, never mapped to Codex. Then run the existing three-device sync smoke with the declared Claude and Codex Adapters; authenticated state, per-asset keys, compare, publish and restore must use canonical package identities. Keep conflict, attachment, neighbor, rollback and zero-diff assertions. Independent third-party package and native consumption verification remain separate.

### Personal Sync reviewed revision enrollment (candidate)

The normal CLI uses `init --sync-repo REPO --adapter ID --trust-revision SHA` to verify the exact branch commit in an isolated temporary checkout, install locked dependencies with scripts disabled, and resolve declared Adapters without rendering or scheduling. Without approval, unenrolled third-party selections remain refused. Stale approval and undeclared identities must fail without device binding state; binding does not grant receive authorization.


### External sync file-level contract (#44)
An independent external Adapter uses the public read/write plan contract and a non-official skill root. After ordinary CLI enrollment, unreviewed Receive writes no target files; reviewed Receive produces the body and repeated Receive has zero changes. Compare, Publish and Restore must preserve canonical identity and unmanaged neighbors. Synthetic file evidence is not native consumption.


### Cross-platform third-party enrollment smoke contract

Windows CI 52476446139 failed launching the fixture npm process (spawnSync npm ENOENT), before Adapter assertions. Reuse the existing sync smoke Windows npm.cmd and explicit shell invocation for fixed npm arguments only; Git uses an isolated empty global configuration, no newline conversion or signing, and necessary Windows system environment. Do not remove assertions, increase timeouts, or skip Windows. The two Linux Grok failures are separate; this change is not three-platform proof.

### P0: Multi-Adapter selected-skill contract

- Explicitly selected Adapters use one batch plan and authorization gate; identities must not be collapsed by target name. Preview never writes targets; apply projects skills to each target, and repeated check makes no changes. Missing, disabled or untrusted targets must not cause partial writes. Shared physical paths retain RFC-0010 per-asset ownership. Independent Grok provider and native consumption require separate verification.

### Grok provider contract (#44 P0)

Grok is an independent skills-only Extension using the shared .agents/skills projection for both scopes. Other capabilities remain unsupported. Preserve .grok/skills originals and unmanaged neighbors; file-level tests never imply native confirmation. Default CLI composition and discovery migration are separate integration gates.

Grok catalog integration: declare the independent provider in the replaceable build composition. Its primary projection remains .agents/skills; additional read-only inventory roots must be declared by provider metadata, validated as safe relative paths, and must not become write destinations. Preserve the private .grok/skills originals and deduplicate shared physical inventory roots. Verify the existing two Grok CLI regressions without relaxing assertions.


Matrix gate: an Adapter may explicitly declare that it does not project project instructions. By default the instruction marker remains mandatory. Explicit non-support requires absence of instruction output; round-trip evidence still requires both actual contract assertions for the default Artifact, and native consumption remains separate.

### Scope-specific native discovery evidence (#44, 2026-12-30)

On candidate `a3d010e`, native probes used disposable homes and synthetic assets without reading real account configuration. Codex CLI 0.180.0 passed `node scripts/smoke-apply.js --native`: 13 project skills were discovered by path, and the three selected skills and all project rules reached a locally intercepted request without executing a model. `node scripts/verify-codex-native.js` confirmed installation and enablement of the generated plugin via native marketplace/add/list. `node scripts/smoke-personal-sync.js --native` verified user skill discovery for Codex and Claude Code 2.1.353; attachments were checked on disk only. Both positive and negative native Claude plugin validation cases passed.

Grok 1.0.116 ran `inspect --json` in an isolated directory. Neither synthetic marker was present in the baseline inventory. After writing and reading back project/user `.agents/skills` fixtures through the Grok Adapter, the user marker appeared with `source.type=user` and the exact `SKILL.md` path. The project marker was absent and `projectTrusted=false`; trust state is an observed condition, not a proven sole cause. No trust or authentication was changed. User discovery does not establish project usability, and neither the Adapter's `unconfirmed` return nor the capability matrix is changed. Project trust, multiple versions and actual attachment consumption still require independent verification; single-version discovery, plugin validation and intercepted requests do not constitute live model invocation.

2026-12-30: the actual Grok 1.0.116 JSON uses `source.type=user`. Run `node scripts/verify-grok-trust-native.js` to check the native trust negative control in a fresh isolated HOME and Git project: none of four synthetic skills are present at baseline; both project fixtures under `.grok/skills` and `.agents/skills` are absent when `projectTrusted=false`; both user fixtures are discovered with the exact source type and path. The official Skills guide documents that untrusted folders skip project skills. This check grants no trust, reads no account configuration and invokes no model; the negative control does not establish trusted project discovery or complete native confirmation.

For version-specific replay, specify the actual executable and expected version: `node scripts/verify-grok-trust-native.js --binary /absolute/path/to/grok --expect-version 1.0.116`. The two options must be provided together and the version must exactly match the native inspect report; a mismatch fails. Each independent run proves only that version's user discovery and negative project control, not other versions or complete native consumption.

2026-12-30: candidate `a6c27f8` passed the native negative trust control with two actual macOS arm64 Grok versions: 1.0.115 (official npm platform package `@xai-official/grok-darwin-arm64@1.0.115`, archive SHA-512 matched the registry, extracted only into a disposable directory) and the existing 1.0.116. Both runs pinned an absolute executable and expected version: baseline 0/4, user discovery 2/2, untrusted project exclusion 2/2, exit 0, `nativeConfirmation=partial`. No install script, system client change, trust grant or model invocation. Evidence covers only these behaviors in these two versions; trusted project discovery and actual attachment consumption remain unverified.

2026-12-30 follow-up: build Core and the Grok Adapter in an isolated archive of a6c27f8, then run the updated script with 1.0.115 and 1.0.116. Each version passed two actual project/user Adapter projections through the common executor, canonical readback, an empty second plan, attachment bytes and unmanaged original preservation; native user discovery 2/2 (one Adapter output), untrusted project exclusion 2/2. Build Core and the Grok Adapter before the script. Adapter confirmation remains unconfirmed; attachment checks are file evidence, not trusted-project or model consumption.

2026-12-30 CLI integration check: run `npm run build`, then `node scripts/verify-grok-cli-native.js /absolute/path/to/grok 1.0.116` (specify the actual executable and version separately for each other version). In an isolated HOME and Git project verify zero-write preview/check, pending exit 3, apply and repeat check, attachments and unmanaged originals for selected project/user skills. Include a project-local negative control in both scope fixtures, rather than assuming a project without project skills reports untrusted. Native inventory must match the version, scope and exact path; untrusted project fixtures must be absent. This check grants no trust, invokes no model and does not upgrade native confirmation. All four scope fixtures passed on 1.0.115 and 1.0.116; the synthetic HOME and project tree content and mode digests were unchanged by preview, check and repeated apply.

### Native Grok same-name skill discovery contract (#44)

Run `node scripts/verify-grok-collision-native.js BUILT_REPO GROK_BINARY 1.0.116` with an absolute path to the isolated built checkout and exact 1.0.116 binary. Seed an inert project skill as the untrusted negative control in an isolated HOME; the trust status of an empty project is not a substitute. With only the user-level `.grok/skills` original, discover the original. After the Adapter projects the same name into `.agents/skills`, discover only the original while preserving both files and attachments and producing a zero-difference second plan. Remove only the synthetic original and discover the shared projection. This contract is specific to native inventory for the stated version; it grants no trust and proves neither model consumption, actual retirement, nor other versions’ precedence.

2026-12-31: replayed against the exact source files and previously built dependencies of candidate d2f2561 with actual Grok 1.0.115 and 1.0.116 binaries. Both versions passed the four native inventory cases: baseline, private only, same-name shadowing, and shared discovery after removing the synthetic private original; attachments and originals were preserved, and the second plan was empty. The script accepts only these two verified versions; supply the actual absolute binary path and version separately. Other versions or a native version mismatch fail. Adapter confirmation remains unconfirmed.
