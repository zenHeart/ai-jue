# jue-preset-internal

> Internal preset for developing the ai-jue project itself.

Part of the [ai-jue](https://github.com/zenHeart/ai-jue) monorepo.

## Self-hosting capability set

This Preset is the development entry point for the same Capability, Preset,
Canonical DSL, Extension, Adapter, and Artifact workflow used by ai-jue users.
It provides the `adapter-creator` skill, repository governance rules, and the
`repo-governance` command. Adapter implementations reuse the published
`ai-jue-core/testkit`, `jue extension validate`, and `jue apply --dry-run` /
`--check` contracts for validation and review.

The Preset owns development guidance and declarative assets. Core owns the
execution mechanisms, while an Extension owns target mappings and Artifact
strategies.

## Installation

```bash
npm install jue-preset-internal
```

## License

MIT
