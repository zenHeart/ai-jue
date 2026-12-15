# Choose sources and precedence

Decide whether you want a collection, a single capability, or project-specific content.

| Need | Where to declare it |
| --- | --- |
| A team collection | Install a published package or directory with npm, then list it in `presets` in `ai.config.js` |
| One external skill | Use a `file:`, `npm:` or `github:` reference in `capabilities`. See [source formats and pinning](../specs/capability-source.md) |
| Project-specific content | `.ai/` files or inline fields |
| Trusted adapters | `extensions` lists allowed packages. Omission enables discovery of installed adapters |
| Destination | `targets` selects artifact and scope. `tools` holds Agent-specific settings |

## What does `"base"` mean?

`presets: ["base"]` is a package reference. Jue resolves the installed `jue-preset-base` package. Use a short inline field for a one-off override. For a skill you intend to keep, put the trigger in the `description` and the procedure in `.ai/skills/review/SKILL.md`, alongside its attachments. You can start with the [starter skills](./start-with-a-prompt.md) without writing a config.

In Jue 2.7.0, an inline `prompt` replaces a lower layer’s `content`. Use one body field per skill. Attachments with other paths remain in place.

When a skill omits its name or description, Jue uses its ID as the name and `Run the <id> skill.` as the description. Write a specific description to help Agents select the skill.

## When names overlap

In the [composition example](./presets.md#compose), `team` can override matching fields from `base`. Project `.ai/` wins over both. The full order, lowest first, is below.

1. Expand `presets` in array order. Read each preset’s dependencies before its own content.
2. Load `.ai/` and user-maintained context from the root `AGENTS.md`.
3. Load local files in `extends`.
4. Resolve project `capabilities`.
5. Apply inline project fields.

Objects merge recursively by key. Later arrays and scalars win. `context.global` appends across layers. List presets explicitly. Omitting `presets` tries to resolve `base`, and an explicit array requires at least one entry. See [project configuration](../reference/project-config.md).

## Separate source and destination

Run these in the destination project. Replace `../project` with the source project containing installed dependencies. Jue resolves configuration, presets and `.ai/` there and writes Claude Code files here.

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```
