# Choose a source and override project fields

Use standard skills directly. Add `jue.config.js` to [compose presets](./presets.md). npm package `jue-preset-base` can be selected as `"base"`.

Jue expands nested dependencies before each preset, then processes `presets` in order, explicit `capabilities`, original project assets in `.agents/`, user text in the root `AGENTS.md` and inline fields in `jue.config.js`. Objects merge by key, later arrays and scalars win, and global instructions append. An inline body keeps inherited attachments. Different independent copies with the same ID require a source decision.

## Separate source and destination

Run these in the destination project. Replace `../project` with the source project containing installed dependencies. Jue resolves configuration, presets and `.agents/` there and writes Claude Code files here.

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```
