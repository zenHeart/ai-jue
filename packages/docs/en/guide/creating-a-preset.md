# Turn a project skill into a team preset

When two projects maintain the same skill, move the shared content to a regular npm package. Keep project-specific fields and attachments in each project’s `.ai/`.

## 1. Start with one directory

Copy reviewed instructions and supporting files from `.ai/skills/review/` to a sibling `team/` directory. Check relative paths and remove personal paths, credentials and project-specific data.

```text
team/
├── package.json
└── skills/review/
    ├── SKILL.md
    └── references/team.md
```

## 2. Declare the package contents

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "private": true,
  "files": ["skills"]
}
```

Use `private: true` for local sharing. For rules, commands or dependencies, follow the [preset package contract](../reference/preset-manifest.md) for directories and the `ai` field in `package.json`. Update `files` accordingly.

## 3. Test from a consuming project

Run `npm pack --dry-run --ignore-scripts` inside `team/` and confirm the package includes the skill and its attachments. Then [test it locally](./local-preset-development.md).

**Preferred approach** — use `jue apply` to generate each target directory. Install the same package in a second project and check that [project overrides](./presets.md#compose) stay local.
