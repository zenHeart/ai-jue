# Preserve skill attachments when reusing a captured project

Project and preset skills now carry `package.json` and `source.tgz` beside `SKILL.md` through capture and reapplication. This also covers skill subdirectories selected with `path`. Standalone source roots keep those names for the package manifest and archive.

Review the contents of these files before sharing a skill. For existing projects, run `jue apply --adapter workbuddy --dry-run` with your target, review additions, then apply and compare the files with the originals. The base preset includes these checks in both languages.

- ai-jue@v3.1.25
- jue-preset-base@v3.1.25
