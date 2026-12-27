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

- Align the Core peer and development dependency with the 3.2.2 Extension readback contract.

## [3.2.0] (2026-12-23)

- Use Core 3.2 for language-independent asset conversion and preserve full dotted IDs.

## [3.1.4] (2026-12-22)

- Stop before writing a selected MCP server that mixes a URL with local process fields. Check the merged entry even if the file already matches the plan.

## [3.1.3] (2026-12-22)

- Keep rule metadata in a stable order when converting an authored project rule in place.
- Omit redundant HTTP and stdio transport labels when writing MCP servers so Agy can validate the generated plugin in strict mode.

## [3.1.2] (2026-12-22)

- Keep user assets under .gemini/config when a plugin manifest is present in the home directory.

# Changelog

## [3.1.1] (2026-12-22)

- Run only the strict Agy validator in a temporary home and working directory. Keep paths and native diagnostics out of failure reports. A missing CLI leaves confirmation pending, while a timeout or execution error fails validation.

## [3.1.0] (2026-12-22)

- Use a shorter plugin identifier in the shipped fixture so Agy 1.6.1 accepts the MCP tool prefix in strict mode. Document how to preview and install a plugin from a separate Git root.

## [3.0.0] (2026-12-15)

- Breaking change. Build and load Antigravity artifacts with the Core 3 Adapter contract.

## [0.3.1](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-antigravity@v0.3.0...ai-jue-adapter-antigravity@v0.3.1) (2026-12-12)

- Document native installation and verification of plugin identity in Chinese and English.

## [0.3.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-antigravity@v0.2.0...ai-jue-adapter-antigravity@v0.3.0) (2026-12-05)

### Bug fixes

- Generate the literal-credential rejection fixture at test time so published packages pass the privacy scan.

## [0.2.0](https://github.com/zenHeart/ai-jue/compare/ai-jue-adapter-antigravity@v0.1.0...ai-jue-adapter-antigravity@v0.2.0) (2026-12-05)

### Features

- Add project, user, and plugin Artifact mapping for Google Antigravity.
- Add isolated `agy plugin validate --strict --json` confirmation.
- Add contract fixtures and native validation script.

## [0.1.0](https://github.com/zenHeart/ai-jue/releases/tag/ai-jue-adapter-antigravity@v0.1.0) (2026-12-05)

- Initial package scaffold.
