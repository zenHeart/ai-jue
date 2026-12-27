## [3.2.8] (2026-12-27)

- Verify shared-consumer lifecycle and rollback with reusable contracts; generate capability matrix evidence from fresh tests.

## [3.2.7] (2026-12-26)

- Preview and confirm removal of one consumer registration while preserving shared files and other readers.

## [3.2.6] (2026-12-26)

- Preview, confirm and restore one retained Markdown file or mapped JSON field with a verified local backup.

## [3.2.5] (2026-12-26)

- Require recorded consumers for shared updates. Retain omitted Markdown files and verify mapped JSON fields before writing.

## [3.2.4] (2026-12-26)

- Preview, confirm and restore individual retained skills in dedicated roots. Check unchanged shared outputs before applying a batch.

## [3.2.3] (2026-12-26)

- Report retained skill copies during full apply and bind direct updates to the resolved source. Rebuild older direct conversions in a separate project for comparison.

## [3.2.2] (2026-12-25)

- Check selected Extension values against the original request, including empty plans. Roll back failed batch readback. Resolve declared Adapter identities during discovery and capture.

## [3.2.1] (2026-12-23)

- Authenticate private `github:` Capability archives with runtime GitHub credentials while keeping tokens out of presets, caches and logs.

## [3.2.0] (2026-12-23)

- Preserve dotted IDs and attachments. Remove language selection from CLI commands, configuration and loaders. Update scripts that supplied these options.

## [3.1.26] (2026-12-23)

- Keep files, references, scripts and assets in rule, command and subagent frontmatter during capture. Detect differences in these fields before writing.

## [3.1.25] (2026-12-23)

- Preserve package.json and source.tgz beside SKILL.md in project and preset skills and subdirectories selected by path. Keep standalone source metadata separate.

## [3.1.24] (2026-12-23)

- Recognize built-in Adapter aliases during read-only inventory. Resolve IDs, config keys and aliases consistently for Extension diagnostics and fixtures. Require a unique match.

## [3.1.23] (2026-12-23)

- Stop project preview, check and apply when the configuration filename is wrong or project inputs are missing. Authored instructions and local assets still work on their own.

## [3.1.22] (2026-12-22)

- Restore file references shipped inside locked npm presets during frozen apply and check.

## [3.1.21] (2026-12-22)

- Register shared capability types once when multiple Adapter selections refer to the same Extension installation. Keep rejecting duplicate types from different installations.

## [3.1.20] (2026-12-22)

- Resolve explicit bundle identities before preset defaults. Use the Hermes name and version for its own skill plugin.
- Align the bundled installation guide with the base preset. Verify attachments against the installed package and preview a complete project configuration or a single capability.

## [3.1.19] (2026-12-22)

- Use the same cache layout for mirrored and downloaded GitHub archives. Frozen checks can reuse the verified copy. An anonymous 404 now suggests checking visibility and the revision, with local options for private sources.

## [3.1.18] (2026-12-22)

- Reuse shared project instructions in place during direct conversion. Stop the whole batch if a target would write a rule back into the source AGENTS.md. Keep the final newline when capturing the same handwritten instructions. Compare Markdown entries by metadata and text while keeping attachments byte-exact.

## [3.1.17] (2026-12-22)

- Resolve named MCP services with a URL or command. Stop on misplaced service maps and missing names before planning any writes. Packages with only a bin retain their default command.

## [3.1.16] (2026-12-22)

- Reject malformed nested preset lists before writing partial results. Identify the package and invalid field without echoing the value.

## [3.1.15] (2026-12-22)

- Check shared paths before previewing or applying multiple targets. Stop when project instructions would alternate between two different versions, even if one target is already up to date.

## [3.1.14] (2026-12-22)

- Keep the selected source package, configuration key and default artifact when initializing a project from an Adapter. An explicit target still takes precedence. Check existing configuration files for unintended providers before applying.

## [3.1.13] (2026-12-22)

- Use declared source Adapters for direct conversion. Preserve namespaced capability values and validate them before writing. Projects with an extensions list must declare both source and target packages.

## [3.1.12] (2026-12-22)

- Track newly generated project rule and subagent files under .agents so they follow preset updates. Stop before replacing local edits or removing files whose ownership needs review.

## [3.1.11] (2026-12-22)

- Resolve project Adapter IDs against declared packages first. Reject duplicate IDs and stop the entire selection before writing when a requested or configured package is outside the allowlist.

## [3.1.10] (2026-12-22)

- Prepare the initial main branch for private skill repositories on Git 2.25.1, including when the local default branch has another name.

## [3.1.9] (2026-12-22)

- Keep check exit codes when previewing changes. Reject empty or ambiguous source, destination and sync options before loading a project or receiving skills.

## [3.1.8] (2026-12-22)

- Leave subagents and MCP configuration out of new project templates unless supplied by an asset source. Check existing projects for unintended empty sections before applying.

## [3.1.7] (2026-12-22)

- Stop before creating a private repository or publishing an update if Git would omit selected files, including attachments. Report the same error during publication previews.

## [3.1.6] (2026-12-22)

- Prevent a skill restore from publishing a deletion when the selected commit lacks its SKILL.md. Keep full revision IDs and clean titles in both 40- and 64-character Git histories.

## [3.1.5] (2026-12-22)

- Keep personal skill history available after a failed fetch. The history lists the last fetched revision even if one target still has a conflict.

## [3.1.4] (2026-12-22)

- Preserve existing hooks and Claude Code Markdown files when the corresponding source sections are omitted.
- Validate namespaced fixture values against the selected Extension. Invalid or unregistered values fail the check.

## [3.1.3] (2026-12-22)

- Use Core 3.1.3 for named configuration entries.

## [3.1.2] (2026-12-22)

- Use Core 3.1.2 for Windows hook diagnostics.

## [3.1.1] (2026-12-21)

- Refresh the setup guide and installer pairing for the Codex governance fix.

## [3.1.0] (2026-12-21)

- Add WorkBuddy discovery, project conversion and user-scoped MCP migration. Pass explicit capability skipping to the selected adapter.

## [3.0.2] (2026-12-21)

- Skip directories named `git.exe` and inaccessible Windows PATH entries so later Git installations remain discoverable.

## [3.0.1] (2026-12-20)

- Validate explicit sources and check capture conflicts before creating a project configuration. Recognize quoted Windows Git paths.
- Resolve Git for Windows setup, synchronization and frozen checks even when Node cannot launch the bare command. Require semver 7.8.6 or later in the 7.x series.

## [3.0.0] (2026-12-15)

- Breaking change. Use jue.config.js, shared .agents/skills and a separate .ai-jue runtime. Back up existing assets and stop old schedules before upgrading. Grok Build shares skills with Codex.

## [2.7.0] (2026-12-15)

- Keep scheduled updates bound to the user profile that enabled them.
- Preview starter skills, inventory local assets and optionally aggregate recurring session topics.
- Select individual project or personal skills, preserving unrelated files and reporting conflicts.
- Resolve skill body overrides across prompt and content and avoid duplicate attachment reads.

## [2.6.1] (2026-12-15)

- Document direct skill reuse, asset discovery, project capture and preset composition in both languages.

## [2.6.0] (2026-12-15)

- Sync selected Claude Code and Codex user skills through a private Git repository. Preview changes, resolve conflicts, restore revisions and schedule bounded background receives.

## [2.5.1](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.5.0...ai-jue@v2.5.1) (2026-12-12)

- Use the Antigravity plugin manifest name and version when generating native plugins.

## [2.5.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.4.0...ai-jue@v2.5.0) (2026-12-05)

### Features

- Add the built-in Antigravity / Agy Adapter with project, user, and plugin output plus isolated plugin validation.

## [2.4.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.3.0...ai-jue@v2.4.0) (2026-12-04)

### Features

- Add Canonical asset extraction, user-scope reuse, multi-target MVP flows, and five-Agent quick paths.
- Document capability subsets, native confirmation states, and the current Antigravity / Agy boundary.

## [2.3.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.2.2...ai-jue@v2.3.0) (2026-12-02)

### Features

- Add metadata-driven Adapter discovery, a shared apply/inspect write context, and transactional multi-target apply.
- Add Prompt-first onboarding and package the user-facing `ai-jue` Skill in `jue-preset-base`.

## [2.2.2](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.2.1...ai-jue@v2.2.2) (2026-12-02)

### Bug fixes

- `apply --all` prepares every selected Adapter before committing any target Artifact and reports a single transactional failure.

## [2.2.1](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.2.0...ai-jue@v2.2.1) (2026-11-28)

### Bug fixes

- Upgraded zod from 3.25.76 to 4.6.7, clearing GHSA-mrhx-c7xc-m3w5 (zod 3.x has no patch). Project config validation semantics are unchanged — identical accept/reject results and issue paths; configuration error reporting now reads `ZodError.issues` under zod 4.

## [2.2.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.1.4...ai-jue@v2.2.0) (2026-11-28)

### Features

- Capability sources verify SRI integrity (sha256/384/512) for npm and GitHub artifacts and lockfiles; `--frozen` compares the lockfile content hash and never rewrites the lockfile.
- Adapter auto-install is restricted to the five built-in adapter packages and always runs with `--ignore-scripts`; declaring `config.extensions` (including an empty array) now acts as the adapter allowlist.
- Structured degraded/unsupported-capability warnings are printed to stderr before apply writes; confirmation evidence is printed redacted.
- Cross-target conversion contract tests (Claude/Cursor/Codex) guard the portable canonical subset.

### Bug fixes

- `--help`/`--version` no longer execute project config; unknown commands and options fail under yargs strict mode; the i18next support banner is removed.
- `init` templates generate valid config (`presets: [...]`, no dead `@type` import); the default content language resolves to `en` consistently.
- Legacy commands print deprecation notices; `format` only comments Markdown; `list` is read-only; `validate` no longer double-prefixes preset names.
- Top-level `cron` in project config is rejected with a migration hint; Hermes cron moved to `tools.hermes.cron`.
- The release gate now runs the full test suite and the release privacy scan; root `pretest` builds first.

## [2.1.4](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.1.3...ai-jue@v2.1.4) (2026-09-20)

### Features

- Print RFC-0004 Skill link findings from `jue inspect --diagnostics`.

## [2.1.3](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.1.2...ai-jue@v2.1.3) (2026-09-20)

### Features

- Resolve exact `npm:` Capabilities from the declaring Preset's installed direct dependency.
- Route Cursor plugin identity and OpenClaw `bundleFormat: "cursor"` without leaking Cursor variables.

## [2.1.2](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.1.1...ai-jue@v2.1.2) (2026-09-20)

### Bug fixes

- Keep published package metadata free of personal contact fields.
- Derive release-contract versions from in-repo manifests.

## [2.1.1](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.1.0...ai-jue@v2.1.1) (2026-09-19)

### Bug fixes

- Reject incompatible Adapter packages before import and report resolved identity.
- Keep dry-run, check, and diagnostics remote Capability resolution read-only.
- Skip registry lookups for local Presets and fail explicitly for invalid MCP sources.
- Preserve root-relative Skill sidecars when loading Presets.

## [2.1.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v2.0.0...ai-jue@v2.1.0) (2026-08-24)

### Features

- Presets support flat Markdown files and directory layouts for commands,
  rules, agents, and hooks.
- Flat-file language variants select the requested locale without creating
  suffixed Canonical Capability names.
- Flat hooks preserve YAML frontmatter as structured hook metadata.
- Duplicate flat-file and directory definitions fail explicitly.

## [2.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.5.3...ai-jue@v2.0.0) (2026-08-21)

### Breaking changes

- `ai-jue` is a CLI-only package; the non-existent root module entry is removed.
- `jue apply` resolves an explicit `project | user` scope and passes one
  `{ scope, artifactRoot, artifactKind }` context to each Adapter.
- Extension packages are loaded only through their `defineExtension()` default
  export; package-level Adapter method fallbacks are removed.

### Features

- Claude user apply writes target-native user paths while configuration remains
  in the source project.
- `--dry-run` and `--check` no longer initialize config, install Adapters,
  rewrite `ai-jue.lock`, or write Artifacts.
- Apply performs target-native confirmation after atomic execution.

# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.5.2...ai-jue@1.0.0) (2026-08-18)


### Bug Fixes

* support npm Capability Sources on Windows ([#15](https://github.com/zenHeart/ai-jue/issues/15)) ([bcebc1d](https://github.com/zenHeart/ai-jue/commit/bcebc1dafbbfacef4ba1786947498370752ae2f1)), closes [#13](https://github.com/zenHeart/ai-jue/issues/13)
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.5.1...ai-jue@1.0.0) (2026-08-10)


### Bug Fixes

* **security:** bump js-yaml to 4.3.1 (CVE-2026-59870) ([8e5b7a0](https://github.com/zenHeart/ai-jue/commit/8e5b7a06cd8f87c08c1c75b1b58a4dd0d2c6a9dd))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.5.0...ai-jue@1.0.0) (2026-08-06)


### Features

* **apply:** Artifact kind selection + OpenClaw compatible-bundle (RFC-0002) ([996fbb3](https://github.com/zenHeart/ai-jue/commit/996fbb3456c337be90d6d57e6648fc6eca0fe323))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.3.2...ai-jue@1.0.0) (2026-07-27)


### Bug Fixes

* **apply:** tighten Hermes auto-detect footprint away from config.yaml ([eac1b0e](https://github.com/zenHeart/ai-jue/commit/eac1b0ef28a672df424d5e4ba7367b07a16b70d4))
* **capability-source:** isolate the offline-mirror test path from the real cache ([d0d7d91](https://github.com/zenHeart/ai-jue/commit/d0d7d91d12a6699997aede2453d87854c7bcf53b))
* resolve project-local presets in real consumers ([aab6fc8](https://github.com/zenHeart/ai-jue/commit/aab6fc895a2cdf610d0856f12a12baad7ce761b7))


### Features

* add Capability Source (ai.capabilities) resolver and Codex adapter ([18166e2](https://github.com/zenHeart/ai-jue/commit/18166e2a784d70630223123dd17bcd045c3e3846))
* close Jue capability protocol gaps ([e188507](https://github.com/zenHeart/ai-jue/commit/e1885078b620e644968ec195cf867aead57de0af))
* **JUE-301/302/303/401:** Codex, OpenClaw, Hermes Adapters + portable Canonical fixture ([00f19f6](https://github.com/zenHeart/ai-jue/commit/00f19f611c902293a3ccf0c2a0f386d066c8848f))
* standardize Jue capabilities and launch site MVP ([9e1fd2f](https://github.com/zenHeart/ai-jue/commit/9e1fd2fd55b2ecaa4f2f4a69163a62a22361dd15))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.3.1...ai-jue@1.0.0) (2026-03-19)


### Bug Fixes

* fix ai-jue preset error ([3f2a464](https://github.com/zenHeart/ai-jue/commit/3f2a4642005d74d355f572abaa3f056dc1711ac1))
* 完成草 ([b683b0d](https://github.com/zenHeart/ai-jue/commit/b683b0dab47ae6c5844e473f9d631551495836e5))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.3.0...ai-jue@1.0.0) (2026-02-16)


### Bug Fixes

* 完成修改 ([959dc2f](https://github.com/zenHeart/ai-jue/commit/959dc2f5583a7016fdbe951fff04c3011cc70c8e))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.2.0...ai-jue@1.0.0) (2026-02-16)


### Bug Fixes

* fix test error ([6342266](https://github.com/zenHeart/ai-jue/commit/63422661b7366c294cc753543a53d3fd8b4b03c3))


### Features

* implement 'jue format' command and enhance Copilot adapter ([1932176](https://github.com/zenHeart/ai-jue/commit/1932176d7d306b80f595aee4641cf46f1f49e43b))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.1.1...ai-jue@1.0.0) (2026-02-15)


### Bug Fixes

* add draft ([f765a72](https://github.com/zenHeart/ai-jue/commit/f765a72225891c9fce901686918db25280d00449))
* apply adapter install and runtime lang override ([2b52aee](https://github.com/zenHeart/ai-jue/commit/2b52aeecdce8f43c1b7d6fd906347afaf19aaf97))


### Features

* **claude:** command-skill separation and lazy creation pattern ([5454f5c](https://github.com/zenHeart/ai-jue/commit/5454f5ca034b16142e4e13f34dc8909589975a5d))
* Gemini adapter TOML commands, CLI typo tolerance, skills loading fix ([2e712a5](https://github.com/zenHeart/ai-jue/commit/2e712a5f918f24b8918f2fec148995b683920912))
* **gemini:** fix skill mapping and standard-compliant skill generation ([65fdfa8](https://github.com/zenHeart/ai-jue/commit/65fdfa8af9956cecc47bb69df23582349af990dc))
* **gemini:** precision documentation and skill-creator optimization ([5f51d79](https://github.com/zenHeart/ai-jue/commit/5f51d79b8553a63aa5ae86053a70eb7a21560da1))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.1.0...ai-jue@1.0.0) (2026-02-12)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.14...ai-jue@1.0.0) (2026-02-12)


### Bug Fixes

* **commands:** remove unsupported content field in loader ([224f38a](https://github.com/zenHeart/ai-jue/commit/224f38a8b0c141884c35380c33a1b864f87b81bf))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.13...ai-jue@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.12...ai-jue@1.0.0) (2026-02-10)


### Bug Fixes

* 完成国际化任务 ([61bbcb6](https://github.com/zenHeart/ai-jue/commit/61bbcb6f3c69e77ff803af35938755d37b5632ff))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.11...ai-jue@1.0.0) (2026-02-10)


### Bug Fixes

* add ai jue ([b5d6f68](https://github.com/zenHeart/ai-jue/commit/b5d6f6854cc6426155a044af3873d7a075f5fa0f))
* test publish ([0e89d02](https://github.com/zenHeart/ai-jue/commit/0e89d02e56223c9eacd0ab9b7e420bda9d41ba81))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.10...ai-jue@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.9...ai-jue@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.8...ai-jue@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.7...ai-jue@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.6...ai-jue@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.5...ai-jue@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@v1.0.4...ai-jue@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue@1.0.3...ai-jue@1.0.0) (2026-02-09)



# 1.0.0 (2026-02-09)


### Bug Fixes

* fix ci ([5efb5ff](https://github.com/zenHeart/ai-jue/commit/5efb5ff89b5fcb3c7d5abd1d5f571935abd2ccad))
* fix ci bug ([df5ac79](https://github.com/zenHeart/ai-jue/commit/df5ac79ff81ed77f2e514469dc1cf1c0f92bf9d5))


### Features

* init with ai ([24aedc9](https://github.com/zenHeart/ai-jue/commit/24aedc9415ff234ff9d46a98382942c8a64e7c72))



# 1.0.0 (2026-02-09)


### Bug Fixes

* fix ci ([5efb5ff](https://github.com/zenHeart/ai-jue/commit/5efb5ff89b5fcb3c7d5abd1d5f571935abd2ccad))


### Features

* init with ai ([24aedc9](https://github.com/zenHeart/ai-jue/commit/24aedc9415ff234ff9d46a98382942c8a64e7c72))
