# ai-jue Internal Governance

Jue focuses on discovering, capturing, composing and distributing assets. Keep the existing architecture focused on these operations. Preserve user and third-party content in any language and treat dots as part of each ID. Official assets ship as one English source per asset. Handle language selection, translation and preprocessing externally. Keep site localization independent and add no language extension points.

## Delivery

- Align with TODO.md and packages/docs/architecture/adapter-standardization.md.
  Update documentation before implementation. Define complex changes and their
  verification strategy up front. Keep commits small, reviewable and reversible.
  Preserve compatibility by default, mark breaking changes and surface failures.
- Keep both README and site locales consistent with specs and implementation.
  Architecture and Reference specify contracts. Developer pages identify delivery
  status, gaps and plans. Check obsolete terms and commands in both languages.
- Keep public docs positive and self-contained. Define terms once before use,
  link issue numbers, date external evidence and keep historical alternatives
  in RFCs only. Remove explanations that add no actionable information.

## Repository bootstrap

- jue-preset-base serves users. jue-preset-internal supplies only declarative
  governance, bootstrap and extension development assets for this repository.
  Use AGENTS.md, commands/, rules/, hooks/ and tools/ as needed. Store command
  metadata in prompt.md YAML frontmatter.
- Regenerate and commit root AGENTS.md with `npm run bootstrap` after preset edits.
  Run `npm run smoke-apply` and on macOS or Linux `npm run verify:bootstrap`
  to check Codex skill discovery and request contents.
- Build the VS Code extension per packages/vscode-extension/README.md. On macOS
  use `node scripts/verify-vscode-native.js [suite.cjs]` for isolated HOME,
  editor settings and keychain. Temporary suites export only run().
- Use skills/adapter-creator for mapping, round trips and native verification,
  ai-jue-core/testkit for contracts and `jue inspect --extension` for loading.
  Preview with `jue apply --dry-run` and verify with `jue apply --check`.

## Architecture gates

1. Keep the vocabulary limited to Capability, Preset, Canonical DSL, Extension,
   Adapter and Artifact. A new concept requires an RFC demonstrating why these
   six fall short and documenting alternatives considered for removal or merger.
2. Use Canonical DSL as the sole intermediate representation in both directions.
   Extension is the sole executable extension mechanism. An Adapter handles one
   Agent through methods for reading, writing, comparing and confirming.
   Model target configuration, directories, plugins and bundles as Artifacts.
   Keep target terminology local to mappings and execution mechanics in Core.
3. Reuse npm, Node.js and native discovery. Limit custom metadata to required
   pre-execution information missing from standard manifests. Require a second
   concrete use case and executable tests before adding public abstractions.
4. Keep the core CLI to jue init, jue apply and jue inspect. Use inspect
   --diagnostics for diagnosis. Keep internal phases private.
5. Define shared defaults once in Core. Use the validated Extension default
   export as the single source for Adapter methods and capability metadata.
   Consolidate repeated defaults in the host and keep Adapter mappings thin.
6. Declare internal Adapter imports with identical bounded peerDependencies
   and devDependencies ranges for consumer compatibility and Turbo build order.
   Verify both in release tests and update both in release scripts. Avoid
   runtime dependencies introduced solely for build ordering.
