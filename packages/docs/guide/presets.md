# 组合团队预设和项目要求

要让多个 Agent 共用指令、规则、命令、技能、子 Agent、Hooks 和 MCP 配置，请先[创建团队预设](./creating-a-preset.md)，[对照两端的预览](./local-preset-development.md)。下面用 `--skill review` 单独更新一个技能，保留项目其他配置。

告诉 `/jue`“使用团队的 review 技能，为这个项目加一条测试检查，保留团队清单”。

## 用独立项目试一次 {#compose}

在[团队包](./creating-a-preset.md)旁准备空 npm 项目。团队技能名为 `review`，在 `skills/review/references/team.md` 中写入 `team marker`。团队版本留在预设包，项目差异写进 `jue.config.js`。

<details><summary>手动安装两个预设并预览结果</summary>

```bash
npm install -D jue-preset-base ../team
```

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  skills: { review: { prompt: "Check tests. Read references/team.md." } }
}
```

```bash
npx jue apply --skill review --adapter codex --dry-run
npx jue apply --skill review --adapter codex
npx jue apply --skill review --adapter codex --check
```

</details>

新开会话，让 review 说出项目检查和团队附件中的文字。修改本地链接包中的团队附件，再次预览应只更新这一个文件。

## 空项目直接用官方预设 {#install-base}

在另一个有 `package.json` 的空项目中，以 Claude Code 为例。预览后逐项核对目标文件，再执行写入。

**已有项目升级时**，`jue init` 会保留已有的 `jue.config.js`。先备份配置，检查 `agents: {}` 和 `mcp: { servers: {} }`。如果想保留本地设置，移除无意添加的空字段，并核对预设提供的内容。显式的空代理集合可能导致 Claude Code 子代理被删除。再次预览，逐项检查目标路径，包括基础预设会替换的命令。

在文件列表中，`+ create` 表示新增，`~ update` 表示更新，`- delete` 表示删除。

```bash
npm install -D jue-preset-base
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
```

核对预览与预期一致后，再写入并检查结果。

```bash
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

新开 Claude Code 会话，输入 `/jue`，说“只预览这个项目有哪些技能能给 Codex 用”。见[预设目录](../ecosystem/presets.md)和[加载验证](./agent-quickstarts.md#jue-skill)。
