# 在发布前验证本地预设

从[预设目录](./creating-a-preset.md)旁边的消费项目运行以下命令。消费项目需要 `package.json`。

```bash
npm install -D ai-jue ai-jue-adapter-codex ../team
npm ls jue-preset-team
```

npm 默认将外部本地目录链接到 `node_modules/jue-preset-team`。在干净的 CommonJS 项目中创建 `jue.config.js`。已有配置时，只把 `"team"` 加到预设列表并允许 Codex 适配器。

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

改动 `../team/skills/review/references/team.md`，再次预览，核对目标只有对应附件变化。如果没有变化，用 `npm ls` 确认安装的是本地链接，再检查同路径的[项目覆盖](./configuration-guide.md)。

交付前在 `team/` 运行 `npm pack --ignore-scripts`，用产生的 `.tgz` 在空项目再装一次并重复验证。这能发现本地链接掩盖的漏包文件。
