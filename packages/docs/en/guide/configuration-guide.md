# Project Configuration Guide

Most projects need only Presets, Extensions, and a target Artifact. The config
entry is always `ai.config.js`; ESM projects use `export default`, and other
projects use `module.exports`.

```js
export default {
  presets: ["base", "team"],
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
  ],
  targets: {
    claude: { artifact: "project" },
    codex: { artifact: "project" },
    openclaw: { artifact: "workspace" },
    hermes: { artifact: "workspace" },
  },
};
```

Every `targets` entry should appear in `extensions` or resolve through installed
Adapter auto-discovery. See [Project Configuration Reference](../reference/project-config.md)
for the complete field contract.

## 1. When to add configuration

- Reuse a capability collection: `presets`.
- Reference one shared or third-party capability: `capabilities`.
- Explicitly trust and load an Extension: `extensions`.
- Select targets and Artifacts: `targets.<target>.artifact`.
- Select project or user scope: `targets.<target>.scope`.
- Set the unsupported-capability policy: `targets.<target>.onUnsupported`.
- Keep target-private configuration: `tools.<target>`.
- Set the highest-priority project capabilities: inline Canonical fields.

Every `presets` and `extensions` entry is an npm package name. Its source is
determined by the consuming project's `package.json` dependency. Installation
does not grant execution permission; `extensions` is the explicit trust boundary.

## 2. Automatic Artifact selection

`artifact: "auto"` uses the Adapter's stable default Artifact. Select Plugin,
compatible-bundle, skill-plugin, or another non-default shape explicitly with
`artifact` or `--artifact`.

```bash
npx jue apply --adapter codex --artifact plugin --dry-run
```

Automatic selection never performs an implicit install, enable, update, reload,
or user-level write.

## 3. External asset repository

`--config` accepts a config file or asset-repository directory:

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue inspect --config /path/to/asset-repo --extension ai-jue-adapter-codex --diagnostics
```

Presets, `.ai/`, Capabilities, and the lock resolve from the configuration root.
Artifacts still write to the current project or the user root selected by
`--scope user`.

## 4. Multi-target tolerance

The default is `onUnsupported: "error"`. To skip statically unsupported
capabilities explicitly:

```js
export default {
  targets: {
    hermes: { artifact: "workspace", onUnsupported: "skip" },
  },
};
```

CLI `--skip-unsupported` enables the same policy for one run. Skipped capability
names and counts appear as structured warnings; all other errors still fail.

## 5. Verify

```bash
npx jue apply --all --dry-run
npx jue apply --all --check
npx jue apply --all
```

Every degraded, unsupported, or blocked result must be visible before writing.
See [Cross-Agent Migration](migration.md).
