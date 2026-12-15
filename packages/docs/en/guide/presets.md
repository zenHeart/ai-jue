# Combine npm presets, local presets and project assets

Your team shares a checklist, and each project adds its own checks. A preset packages related assets for reuse. Published and local packages share the same [directory and field schema](../reference/preset-manifest.md). Keep project differences in `.ai/`.

## Add a team checklist to an existing skill {#compose}

Continue from [project capture](./migration.md). The project has `.ai/skills/review/` and its `references/check.md` contains `test marker`. Create a sibling directory named `team/` with these four files.

| File under `../team/` | Contents |
| --- | --- |
| `package.json` | `{"name":"jue-preset-team","version":"1.0.0","private":true}` |
| `skills/review/SKILL.md` | Copy the project skill and change its body to `Team review` |
| `skills/review/references/check.md` | `team default` |
| `skills/review/references/team.md` | `team marker` |

Back in the project, install `base` from npm and `team` from disk.

```bash
npm install -D jue-preset-base ../team
```

Set `presets` to `["base", "team"]` in `ai.config.js` and keep your other settings. Here is a minimal CommonJS example. Use `export default` in an ES module project.

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  targets: { codex: { artifact: "project" } }
}
```

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

## Which version wins?

Jue reads `base`, `team` and then the project’s `.ai/`. Look under `.agents/skills/review/`. There is one directory for the skill.

| File | Expected result | Why |
| --- | --- | --- |
| `SKILL.md` | `Read references/check.md…` | Project body wins for the same skill ID |
| `references/check.md` | `test marker` | Project file wins at the same path |
| `references/team.md` | `team marker` | Team-only attachment survives |

Edit `../team/skills/review/references/team.md` and preview again. With npm’s default local link, only that attachment needs updating. To reference a single remote skill, see [configuration and precedence](./configuration-guide.md).

## Start an empty project with the official preset {#install-base}

In a separate empty project with `package.json`, try Claude Code. Review the preview before writing.

```bash
npm install -D jue-preset-base
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

Open a new Claude Code session and type `/ai-jue` followed by “Preview which skills I could use in Codex.” See the [preset catalog](../ecosystem/presets.md) and [discovery checks](./agent-quickstarts.md#four-skills).
