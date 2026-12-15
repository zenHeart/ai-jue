# Choose sources and precedence

Decide whether you want a collection, a single capability, or project-specific content.

| Need | Where to declare it |
| --- | --- |
| A team collection | Install a published package or directory with npm, then list it in `presets` in `ai.config.js` |
| One external skill | Use a `file:`, `npm:` or `github:` reference in `capabilities`. See [source formats and pinning](../specs/capability-source.md) |
| Project-specific content | `.ai/` files or inline fields |
| Trusted adapters | `extensions` lists allowed packages. Omission enables discovery of installed adapters |
| Destination | `targets` selects artifact and scope. `tools` holds Agent-specific settings |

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
