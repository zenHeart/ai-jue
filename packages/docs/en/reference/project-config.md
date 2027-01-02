# Project configuration

`jue.config.js` is optional. The default workspace is the Git worktree root, or the current directory outside Git. Use `--config` to select another source directory or its configuration file. The destination remains the authorized workspace or user home. Review JavaScript before loading it. Use `export default` in ES modules.

When moving settings from JSON, review the fields and export the object from `jue.config.js` as shown below. If Jue finds only a different `jue.config.*` filename, project loading stops. With both files present, Jue reads `jue.config.js`.

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  skills: { review: { prompt: "Check tests. Read references/team.md." } }
}
```

Jue expands nested dependencies before each preset, then processes `presets` in order, explicit `capabilities`, original project assets in `.agents/`, user text in the root `AGENTS.md` and inline fields in `jue.config.js`. Objects merge by key, later arrays and scalars win, and global instructions append. An inline body keeps inherited attachments. Different independent copies with the same ID require a source decision.

When the target reads the same root `AGENTS.md`, Jue preserves user text in place. Only preset and inline instructions go in the managed block. After you remove the last instruction source, the next full apply removes the managed block and preserves every byte outside it. Other targets receive the combined instructions.

## Scope and local data

- `extensions` lists trusted packages. `targets` selects `enabled`, `artifact`, `scope` and `onUnsupported` per Adapter. `--scope` overrides the target. Use `tools` for private target settings.
- `runtimeDir` is a relative project path, default `.ai-jue`. `JUE_HOME` is an absolute personal path, default `~/.ai-jue`. Choose separate empty directories. Keep both out of version control and packages.
- Maintain original skills under `.agents/skills/<id>/`. Generated files use local receipts. A matching existing file retains its owner. Preserve unresolved local edits.

Without an explicit target or a selected source, `init` generates `targets` from the distribution composition’s default target list. Available Adapters remain in `extensions`. A default recommendation is not evidence of compatibility with arbitrary presets. Use `--adapter` to select another target explicitly; unsupported assets still follow the existing error policy.

[Preset](preset-manifest.md) · [Capability](../specs/capability-source.md) · [CLI](cli/workflow.md)

## Local Git exclusions

A project runtime contains its own `.gitignore`. In an ordinary worktree with a dedicated `.git` directory, Jue appends only the managed skill file paths to the local Git exclude file after writing the skill. Existing rules stay intact. Linked worktrees share Git metadata, so check their exclusion rules separately.

Use `jue inspect --diagnostics` to find tracked runtime records and ignored shared files. Review the paths to distinguish generated copies from originals. Check `git status --ignored` before committing.

## Shared skills in Grok Build

Use `--adapter grok` for starter skills, selected skills and personal sync. The installed Codex Adapter writes the shared Agent Skills format once. Verify discovery in each client separately. For an existing Grok-specific skill compare the two copies before enabling it.
