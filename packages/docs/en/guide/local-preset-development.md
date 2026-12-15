# Test a local preset before publishing

Run these commands in a consuming project with `package.json` next to the [preset directory](./creating-a-preset.md).

```bash
npm install -D ai-jue ai-jue-adapter-codex ../team
npm ls jue-preset-team
```

By default npm links the external directory at `node_modules/jue-preset-team`. Create `jue.config.js` in a clean CommonJS project. For an existing configuration add `"team"` to the presets and allow the Codex adapter.

```js
module.exports = {
  presets: ["team"],
  extensions: ["ai-jue-adapter-codex"]
}
```

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

Edit `../team/skills/review/references/team.md`, then preview again. Only the corresponding attachment should change. If nothing changes, confirm the link with `npm ls` and check [project overrides](./configuration-guide.md) at the same path.

Before distribution run `npm pack --ignore-scripts` in `team/`. Install the resulting `.tgz` in a clean project and repeat the checks to catch files omitted from the package.
