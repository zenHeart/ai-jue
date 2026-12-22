# Keep the selected Adapter after project capture

When creating a configuration with `jue init --from`, Jue keeps the selected source as the default target and reads its configuration key and artifact from the loaded Adapter. A custom provider can share a built-in ID without switching writers on the next apply. Use `--adapter` to choose a different target.

Existing configuration files stay unchanged. Review `extensions` and `targets` in earlier projects, then run `jue apply --dry-run` to confirm the destination before writing.

- ai-jue@v3.1.14
- jue-preset-base@v3.1.14
