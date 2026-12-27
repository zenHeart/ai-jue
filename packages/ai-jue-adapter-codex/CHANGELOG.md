## [3.2.8] (2026-12-27)

- Align with the 3.2.8 Core peer contract; retain existing Adapter behavior.

## [3.2.7] (2026-12-26)

- Align with Core 3.2.7 and verify project outputs against the generated support matrix.

## [3.2.6] (2026-12-26)

- Use Core 3.2.6 for the verified output lifecycle and rollback checks.

## [3.2.5] (2026-12-26)

- Use the 3.2.5 Core workspace mapping contract.

## [3.2.4] (2026-12-26)

- Require Core 3.2.4 for shared output checks during joint applies.

## [3.2.2] (2026-12-25)

- Align the Core peer and development dependency with the 3.2.2 Extension readback contract.

## [3.2.0] (2026-12-23)

- Use Core 3.2 for language-independent asset conversion and preserve full dotted IDs.

## [3.1.5] (2026-12-22)

- Map MCP `disabled` to Codex TOML `enabled` in both directions. Reapply user settings to update existing entries. Conflicting flags stop the write.

## [3.1.4] (2026-12-22)

- Keep user skills under .agents/skills when a Codex plugin shares the home root. Reject user plugin writes and validation.

## [3.1.3] (2026-12-22)

- Preserve unlisted user MCP servers in config.toml and skip reformatting equivalent settings.

## [3.1.1] (2026-12-21)

- Carry project rules into the managed AGENTS.md block and expose project commands as explicit-only jue-command-<id> skills. Reject name conflicts before writing.

## [3.0.0] (2026-12-15)

- Breaking change. Use Core 3 and share .agents/skills with Grok Build for projects and users.

## [0.6.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.5.0...ai-jue-adapter-codex@v0.6.0) (2026-12-04)

### Features

- Add user-scope context, Skills, MCP mapping and plugin confirmation coverage.

## [0.5.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.4.2...ai-jue-adapter-codex@v0.5.0) (2026-12-02)

### Features

- Migrate `read()` to the shared Artifact-kind contract and keep project-only context out of Plugin reads.

## [0.4.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.4.1...ai-jue-adapter-codex@v0.4.2) (2026-12-02)

### Bug fixes

- Align the Adapter release with the transactional Core executor.

## [0.4.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.4.0...ai-jue-adapter-codex@v0.4.1) (2026-11-28)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.1.1 (zod 4.6.7).

## [0.4.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.3.4...ai-jue-adapter-codex@v0.4.0) (2026-11-28)

### Features

- Hook `commandWindows` round-trips losslessly.

### Bug fixes

- MCP write path rejects literal credentials, including values serialized through the JSON config.
- Native confirmation validates the real plugin artifact (parses the manifest, installs the artifact copy with a minimal environment, cleans up temp dirs) instead of probing a synthetic plugin; missing or invalid artifacts report `failed` with evidence.
- `config.toml` is parsed with a real TOML parser.

## [0.3.4](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.3.3...ai-jue-adapter-codex@v0.3.4) (2026-09-20)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.0.4.

## [0.3.3](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.3.2...ai-jue-adapter-codex@v0.3.3) (2026-09-20)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.0.3.

## [0.3.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.3.1...ai-jue-adapter-codex@v0.3.2) (2026-09-20)

### Bug fixes

- Keep published package metadata free of personal contact fields.
- Align the Core peer range with the current in-repo Core release.

## [0.3.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.3.0...ai-jue-adapter-codex@v0.3.1) (2026-09-19)

### Bug fixes

- Preserve root-relative Skill sidecars in generated Codex artifacts.

## [0.3.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.2.1...ai-jue-adapter-codex@v0.3.0) (2026-08-21)

### Breaking changes

- The default Extension export is the only package entry and requires
  `ai-jue-core@^2.0.0` with an explicit project target context.

### Bug fixes

- Ships `@iarna/toml` as a runtime dependency so isolated consumers can load
  the packed Adapter.

# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-codex@v0.2.0...ai-jue-adapter-codex@1.0.0) (2026-08-06)


### Features

* **apply:** Artifact kind selection + OpenClaw compatible-bundle (RFC-0002) ([996fbb3](https://github.com/zenHeart/ai-jue/commit/996fbb3456c337be90d6d57e6648fc6eca0fe323))
# 1.0.0 (2026-07-27)


### Features

* add Capability Source (ai.capabilities) resolver and Codex adapter ([18166e2](https://github.com/zenHeart/ai-jue/commit/18166e2a784d70630223123dd17bcd045c3e3846))
* **JUE-301/302/303/401:** Codex, OpenClaw, Hermes Adapters + portable Canonical fixture ([00f19f6](https://github.com/zenHeart/ai-jue/commit/00f19f611c902293a3ccf0c2a0f386d066c8848f))
