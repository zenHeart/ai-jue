# Preserve rule, command and subagent metadata during capture

`jue init --from` now preserves `files`, `references`, `scripts` and `assets` in rule, command and subagent frontmatter. It also reports conflicts when only these fields differ. Skill attachments continue to use separate files.

For older captures, keep the originals. Preview again with `jue init --from claude --dry-run` using your source Adapter. Compare the metadata and reconcile conflicts before saving. The base preset includes bilingual checks for rule scope and metadata.

- ai-jue@v3.1.26
- jue-preset-base@v3.1.26
