# ai-jue-adapter-antigravity

把 Jue 预设转换为 Google Antigravity（Agy）的项目配置、用户配置或插件。

## 安装

```bash
npm install -D ai-jue ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
```

项目组件写入 `.agents/`，用户组件写入 `~/.gemini/config/`。命令转换为 Agy 技能。
使用 CLI 2.5.1 或更高版本时，`tools.antigravity.pluginManifest` 指定生成插件的名称和版本。

## 在 Agy 中验证插件

在生成的插件目录执行以下命令。检查列表中的插件名、版本、技能和启用状态。

```bash
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

[中文使用指南](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/agents/antigravity.md) · [English guide](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/en/agents/antigravity.md)
