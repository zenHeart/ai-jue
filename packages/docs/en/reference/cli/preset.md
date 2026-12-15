# Install and check presets

Check the installed versions and resulting files in the consumer project. The commands assume the [composition example](../../guide/presets.md).

```bash
npm ls jue-preset-base jue-preset-team
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex --check
```

Use `--check` on generated files. For initial generation or updates, review the preview and run `npx jue apply --adapter codex` first.

Run `npm pack --dry-run --ignore-scripts` in the preset source directory to inspect package contents. See the [preset package contract](../preset-manifest.md) and [local verification](../../guide/local-preset-development.md).
