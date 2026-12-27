## [3.2.8] (2026-12-27)

- Align with the 3.2.8 Core peer contract; retain existing Adapter behavior.

## [3.2.7] (2026-12-26)

- Align with Core 3.2.7 and verify project outputs against the generated support matrix.

## [3.2.6] (2026-12-26)

- Use Core 3.2.6 for the verified output lifecycle and rollback checks.

## [3.2.5] (2026-12-26)

- Track named MCP servers as complete definitions in workspace plans.

## [3.2.4] (2026-12-26)

- Require Core 3.2.4 for shared output checks during joint applies.

## [3.2.2] (2026-12-25)

- Declare inventory discovery markers separately from project selection. Require Core 3.2.2.

## [3.2.0] (2026-12-23)

- Use Core 3.2 for language-independent asset conversion and preserve full dotted IDs.

## [3.1.4] (2026-12-22)

- Reject plugin confirmation in user scope before invoking Claude Code. Use project scope for plugin validation.

## [3.1.3] (2026-12-22)

- Preserve unlisted user MCP servers when adding or replacing a server in .claude.json.

## [3.1.2] (2026-12-22)

- Diagnose the Windows command written to the native hook, falling back to the default script for blank overrides.

## [3.0.1] (2026-12-20)

- Read standalone CLAUDE.md instructions and keep project file imports inside the project.

## [3.0.0] (2026-12-15)

- Breaking change. Use Core 3 and expose Claude Code skill locations for project and user discovery.

## [2.3.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.2.0...ai-jue-adapter-claude@v2.3.0) (2026-12-04)

### Chores

- Align the Core peer range for the coordinated MVP release.

## [2.2.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.1.2...ai-jue-adapter-claude@v2.2.0) (2026-12-02)

### Features

- Migrate `read()` to the shared Artifact-kind contract while preserving the markerless project Plugin fallback.

## [2.1.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.1.1...ai-jue-adapter-claude@v2.1.2) (2026-12-02)

### Bug fixes

- Align the Adapter release with the transactional Core executor.

## [2.1.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.1.0...ai-jue-adapter-claude@v2.1.1) (2026-11-28)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.1.1 (zod 4.6.7).

## [2.1.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.0.4...ai-jue-adapter-claude@v2.1.0) (2026-11-28)

### Bug fixes

- MCP write path rejects literal credentials in env, headers, and args.
- Native confirmation returns `unconfirmed` instead of failing when the Claude CLI is missing.

## [2.0.4](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.0.3...ai-jue-adapter-claude@v2.0.4) (2026-09-20)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.0.4.

## [2.0.3](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.0.2...ai-jue-adapter-claude@v2.0.3) (2026-09-20)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.0.3.

## [2.0.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.0.1...ai-jue-adapter-claude@v2.0.2) (2026-09-20)

### Bug fixes

- Keep published package metadata free of personal contact fields.
- Align the Core peer range with the current in-repo Core release.

## [2.0.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v2.0.0...ai-jue-adapter-claude@v2.0.1) (2026-09-19)

### Bug fixes

- Preserve root-relative Skill sidecars in generated Claude artifacts.

## [2.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.4.1...ai-jue-adapter-claude@v2.0.0) (2026-08-21)

### Breaking changes

- The default Extension export is the only package entry and requires
  `ai-jue-core@^2.0.0`.
- Adapter methods require the resolved target context.

### Features

- Adds verified Claude user mappings for context, rules, commands, skills,
  agents, settings/hooks, and MCP without relying on `cwd = home`.

# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.4.0...ai-jue-adapter-claude@1.0.0) (2026-08-06)


### Features

* **apply:** Artifact kind selection + OpenClaw compatible-bundle (RFC-0002) ([996fbb3](https://github.com/zenHeart/ai-jue/commit/996fbb3456c337be90d6d57e6648fc6eca0fe323))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.2.0...ai-jue-adapter-claude@1.0.0) (2026-07-27)


### Bug Fixes

* 完成修改 ([6efba0b](https://github.com/zenHeart/ai-jue/commit/6efba0bf413b8fbf4c48c311360a9b5ac6a2abb7))
* 完成草 ([4f67f35](https://github.com/zenHeart/ai-jue/commit/4f67f354cbe14c0e8b551a25ca2c6f1cd064bb0b))


### Features

* add Capability Source (ai.capabilities) resolver and Codex adapter ([18166e2](https://github.com/zenHeart/ai-jue/commit/18166e2a784d70630223123dd17bcd045c3e3846))
* close Jue capability protocol gaps ([e188507](https://github.com/zenHeart/ai-jue/commit/e1885078b620e644968ec195cf867aead57de0af))
* **JUE-301/302/303/401:** Codex, OpenClaw, Hermes Adapters + portable Canonical fixture ([00f19f6](https://github.com/zenHeart/ai-jue/commit/00f19f611c902293a3ccf0c2a0f386d066c8848f))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.1.0...ai-jue-adapter-claude@1.0.0) (2026-02-15)


### Bug Fixes

* 支持 claude ([a6ce7e2](https://github.com/zenHeart/ai-jue/commit/a6ce7e2b178e2872f74925bfa584ec7b7068ba96))


### Features

* **claude:** command-skill separation and lazy creation pattern ([5454f5c](https://github.com/zenHeart/ai-jue/commit/5454f5ca034b16142e4e13f34dc8909589975a5d))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.11...ai-jue-adapter-claude@1.0.0) (2026-02-12)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.10...ai-jue-adapter-claude@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.9...ai-jue-adapter-claude@1.0.0) (2026-02-10)


### Bug Fixes

* 完成国际化任务 ([61bbcb6](https://github.com/zenHeart/ai-jue/commit/61bbcb6f3c69e77ff803af35938755d37b5632ff))



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.8...ai-jue-adapter-claude@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.7...ai-jue-adapter-claude@1.0.0) (2026-02-10)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.6...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.5...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.4...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.3...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@v1.0.2...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-claude@1.0.1...ai-jue-adapter-claude@1.0.0) (2026-02-09)



# 1.0.0 (2026-02-09)


### Bug Fixes

* fix ci bug ([df5ac79](https://github.com/zenHeart/ai-jue/commit/df5ac79ff81ed77f2e514469dc1cf1c0f92bf9d5))


### Features

* init with ai ([24aedc9](https://github.com/zenHeart/ai-jue/commit/24aedc9415ff234ff9d46a98382942c8a64e7c72))



# 1.0.0 (2026-02-09)


### Features

* init with ai ([24aedc9](https://github.com/zenHeart/ai-jue/commit/24aedc9415ff234ff9d46a98382942c8a64e7c72))


