---
name: adapter-creator
description: Creates or optimizes ai-jue Agent Adapters (Native ⇄ Canonical DSL). Use when user asks to "create adapter for [agent]", "add support for [agent]", or "optimize/update [agent] adapter".
compatibility: Works in ai-jue monorepo with TypeScript/npm workspaces.
metadata:
  version: 6.4.0
  tags: [adapter, capability-mapping, native-verification, equivalence-contracts, agentic-workflow, shared-contract-tests]
---

# Adapter Creator

Start with one user task and one native project. Reuse the nearest working
Adapter, Core mappings and contract tests. Expand to other scopes only when
the target has a verified consumer for them.

## 0. Select the smallest change

- For an existing target, add the missing behavior to its fixture first.
  For a new target, use `packages/ai-jue-adapter-<agent>`. Keep synthetic
  targets under `packages/ai-jue-core/test/fixtures/neutral-adapter`.
- Run `npm run smoke-apply` to check repository bootstrap. Use
  `npm run verify:bootstrap` with Codex on macOS or Linux for native
  evidence about the development assets. Verify the new target separately.

## 1. Map one user journey

Read the version-matched CLI help, official docs and
`packages/docs/architecture/adapter-standardization.md`. For each claimed
capability record the source, scope, native path, read-back shape, loss and
confirmation command. Grade lossy mappings as degraded. Identify what
a model actually sees when two capabilities share one native path.

## 2. Build a minimal fixture

Start from `packages/ai-jue-adapter-claude/test/contract.test.ts` or
`packages/ai-jue-adapter-codex/test/contract.test.ts`. Use a temporary home,
synthetic text unique to each asset, unrelated user content and one nested
attachment. Keep an invalid case. For Antigravity consult
`references/antigravity-native-mapping.md`.

For user scope, put a plugin marker and a different copy of the same skill
at the home root. Omit `artifactKind` and verify native read-back and a
clean second write. Reject explicit plugin reads and writes before delegation.
Extend `packages/ai-jue/test/user-scope.test.ts` for each built-in target.

## 3. Declare the Adapter

- Export `defineExtension({ adapters: [...] })` as default. Set aliases,
  discovery paths, supported scopes, artifacts and skill roots on the
  Adapter. Keep each imported workspace dependency at the same bounded
  range in `peerDependencies` and `devDependencies`. Update the lockfile.
- For a built-in target update `scripts/generate-builtin-adapter-bootstrap.js`,
  build the package, run `npm run generate:adapter-bootstrap`, then rebuild
  the CLI. Check `adapter-discovery.test.ts` and `jue inspect --extension`.
  Verify package resolution from an empty consumer.

## 4. Map and round-trip

Use `references/IMPLEMENTATION-patterns.md` and the closest matching
`src/capabilities/` directory. Reuse Core factories for files, directories
and managed blocks. Normalize a shared native surface once before writing.
Return changes for Core to apply. Reject collisions and unsafe paths before
writing. Keep platform-specific losses visible in the fixture.

## 5. Prove behavior

Use `defineAdapterContractSuite` from `ai-jue-core/testkit`. Test both
directions, preserved user content, invalid inputs, rollback and a stable
second apply. For a degraded capability assert its actual native content.
Run `jue apply --dry-run`, apply, then `jue apply --check`. Change just one
source asset at a time. Require drift detection, reapply and check again.

For a flat Markdown file or mapped JSON key, register
`defineOutputLifecycleSuite` from `ai-jue-core/testkit` with the built CLI.
Use two full fixtures differing by one omitted output. Check the whole
field or one named entry as declared by the mapping. See section 9 of
`references/IMPLEMENTATION-patterns.md`. Keep removal, backup and recovery
in the host. Verify changed files, shared readers and failed restores
separately before claiming lifecycle support.

For shared copies, use `defineSharedConsumerSuite` from `ai-jue-core/testkit`
with the built CLI and both Extension paths. For named MCP services, supply
`serviceKeys` identifying the native JSON container; compare every other
field, not just a sibling marker. Exercise joint registration, partial update
refusal, confirmed detachment with unchanged bytes and rejoining with a fresh
plan. Verify source and scope binding and last-consumer protection in an
independent fixture; rejected operations must preserve the fixture and receipts.
The shared suite also checks retirement refusal before and after detachment,
including unchanged receipt and file permission bits. The CLI integration tests
inject a one-shot failure after a real signed receipt write, compare the full
fixture with `sharedFixtureDigest`, and retry the original confirmation.
This proves file behavior only; verify retirement rights and native
consumption separately.
Run `npm run generate:matrix` after changing an Adapter declaration or
mapping. Compare the two generated tables with the handoff fixture and
check degraded or omitted values before committing.

## 6. Confirm consumption

Verify the exact generated path in the target's inventory. Invoke a named
fixture and check its unique body at the consumer. Record the CLI version,
scope, command, observed result and remaining limitations separately for
discovery, request injection and model execution. Keep unsupported or
unavailable checks explicit. Use synthetic data and an isolated profile.

Update both locales using `references/README-template.md`. Run `npm run release-gate` and
`git diff --check` before delivery.

## 7. Check release dependencies

Compare the registry packages in `scripts/smoke-published-guides.js` with
`release-note.md`. Verify every out-of-batch dependency with
`npm view <name>@<version> version --registry=https://registry.npmjs.org`.
For a new package, isolate its authorized first publish, check the package's
trusted publisher against the repository and workflow, and install the exact
version from npm in an empty project before making it a shared release
dependency. Record archive and registry results separately.
