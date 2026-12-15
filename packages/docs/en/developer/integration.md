# Reuse assets in scaffolding and CI

Include the [tested configuration](../guide/presets.md), `.agents/`, `package.json` and lockfiles in a template. Test preset, attachment and adapter resolution from a clean install. Bundle local directory dependencies with the template or replace them with installable packages.

## Project setup

```bash
npm ci
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

## Continuous integration

For committed outputs, run `npx jue apply --adapter codex --check` directly after `npm ci` in a trusted checkout so stale files fail the build. For generated-on-install outputs, generate first and check convergence with the same options.

`jue-preset-internal` holds this repository’s bootstrap and governance rules. Use `jue-preset-base` or a team preset for general templates.
