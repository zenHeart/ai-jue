# jue-preset-internal

> Internal preset for developing the ai-jue project itself.

Part of the [ai-jue](https://github.com/zenHeart/ai-jue) monorepo.

## Self-hosting capability set

This Preset is the development entry point for the same Capability, Preset,
Canonical DSL, Extension, Adapter, and Artifact workflow used by ai-jue users.
It provides the `adapter-creator` skill, repository governance rules, and the
`repo-governance` command. Adapter implementations reuse the published
`ai-jue-core/testkit`, `jue inspect --extension`, and `jue apply --dry-run` /
`--check` contracts for validation and review.

The Preset owns development guidance and declarative assets. Core owns the
execution mechanisms, while an Extension owns target mappings and Artifact
strategies.

## Use in this repository

This private npm workspace is selected by the root `jue.config.js`. Edit repository-specific rules and skills here. Keep general skills in `jue-preset-base`.

From the repository root, run `npm ci`, `npm run build` and `npm run bootstrap -- --dry-run`. Review the affected files, then run `npm run bootstrap` and `npm run bootstrap -- --check`. Commit the refreshed root `AGENTS.md` with any changes to its sources. See the [bootstrap runbook](../docs/en/specs/preset-internal.md).

## License

MIT
