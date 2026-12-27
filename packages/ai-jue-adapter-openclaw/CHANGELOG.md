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

## [3.0.3] (2026-12-22)

- Match a single enabled, loaded bundle across OpenClaw inventory and JSON inspection. Check the manifest name, declared version, plugin ID and bundle format. Keep raw CLI output out of error messages.

## [3.0.2] (2026-12-22)

- Check local install options before confirming a compatible bundle. Verify the installed identity and bundle format in an isolated profile.

## [3.0.1] (2026-12-22)

- Keep user operations in .openclaw/workspace and reject user bundle writes before delegation. Confirm user skills and hooks in OpenClaw.

## [3.0.0] (2026-12-15)

- Breaking change. Use Core 3 and recognize Claude and Codex manifests for compatible bundles.

## [0.6.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.5.0...ai-jue-adapter-openclaw@v0.6.0) (2026-12-04)

### Features

- Add user-scope workspace output, compatible-bundle coverage, and explicit capability boundaries.

## [0.5.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.4.2...ai-jue-adapter-openclaw@v0.5.0) (2026-12-02)

### Features

- Migrate `read()` to the shared Artifact-kind contract and fail explicitly for non-workspace reads.

## [0.4.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.4.1...ai-jue-adapter-openclaw@v0.4.2) (2026-12-02)

### Bug fixes

- Align the Adapter release with the transactional Core executor.

## [0.4.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.4.0...ai-jue-adapter-openclaw@v0.4.1) (2026-11-28)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.1.1 (zod 4.6.7).

## [0.4.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.5...ai-jue-adapter-openclaw@v0.4.0) (2026-11-28)

### Bug fixes

- MCP write path rejects literal credentials in env, headers, and args.
- Shell hooks now render as a valid CommonJS handler wrapper instead of raw shell text in `handler.js`.

## [0.3.5](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.4...ai-jue-adapter-openclaw@v0.3.5) (2026-09-20)

### Bug fixes

- Align the Core peer range with ai-jue-core 2.0.4.

## [0.3.4](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.3...ai-jue-adapter-openclaw@v0.3.4) (2026-09-20)

### Features

- Accept explicit `tools.openclaw.bundleFormat: "cursor"` without changing `auto`.

## [0.3.3](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.2...ai-jue-adapter-openclaw@v0.3.3) (2026-09-20)

### Bug fixes

- Align Core, Claude, and Codex peer ranges with the current in-repo releases.

## [0.3.2](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.1...ai-jue-adapter-openclaw@v0.3.2) (2026-09-19)

### Bug fixes

- Preserve root-relative Skill sidecars across workspace and bundle artifacts.
- Require contained regular marker files and exact native inventory identity.
- Confirm bundle format through isolated install, list, and inspect operations.

## [0.3.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.3.0...ai-jue-adapter-openclaw@v0.3.1) (2026-08-24)

### Bug fixes

- Preserve portable Skill `scripts` and `assets` across OpenClaw workspace
  and compatible-bundle artifacts.
- Publish public project metadata without a placeholder contact email.

## [0.3.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.2.2...ai-jue-adapter-openclaw@v0.3.0) (2026-08-21)

### Breaking changes

- The default Extension export is the only package entry and requires the new
  Core target context plus bounded Claude/Codex peer ranges.

### Bug fixes

- Native confirmation always uses an isolated temporary home and never creates
  or removes the operator's real OpenClaw profile.

# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.2.1...ai-jue-adapter-openclaw@1.0.0) (2026-08-10)


### Bug Fixes

* **security:** bump js-yaml to 4.3.1 (CVE-2026-59870) ([8e5b7a0](https://github.com/zenHeart/ai-jue/commit/8e5b7a06cd8f87c08c1c75b1b58a4dd0d2c6a9dd))
# [1.0.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-openclaw@v0.2.0...ai-jue-adapter-openclaw@1.0.0) (2026-08-06)


### Features

* **apply:** Artifact kind selection + OpenClaw compatible-bundle (RFC-0002) ([996fbb3](https://github.com/zenHeart/ai-jue/commit/996fbb3456c337be90d6d57e6648fc6eca0fe323))
# 1.0.0 (2026-07-27)


### Features

* **JUE-301/302/303/401:** Codex, OpenClaw, Hermes Adapters + portable Canonical fixture ([00f19f6](https://github.com/zenHeart/ai-jue/commit/00f19f611c902293a3ccf0c2a0f386d066c8848f))
