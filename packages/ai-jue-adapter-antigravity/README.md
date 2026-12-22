# ai-jue-adapter-antigravity

把 Jue 预设转换为 Google Antigravity（Agy）的项目配置、用户配置或插件。

## 安装

```bash
npm install -D ai-jue ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
```

项目组件写入 `.agents/`，用户组件写入 `~/.gemini/config/`。命令转换为 Agy 技能。
`tools.antigravity.pluginManifest` 指定生成插件的名称和版本。

MCP 服务在本地命令和 HTTP 之间切换时，先预览。若选中的服务合并后同时含有 `url` 和 `command`、`args`、`env` 中的任一项，适配器会在写入前停止。空数组和空对象也会触发检查。核对来源和 `mcp_config.json` 里的同名项。需要保留两者时另选服务名，或先备份文件，人工核对并调整字段后再试。

## 在 Agy 中验证插件

使用独立 Git 根目录输出插件。插件和 MCP 服务使用短名称，为工具名留出空间。

适配器在临时用户目录中校验插件。找不到 `agy` 时返回 `unconfirmed`，校验失败时返回 `failed`。在生成的插件目录执行以下命令，校验通过后再安装。检查列表中的插件名、版本、技能和启用状态。

```bash
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

[中文使用指南](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/agents/antigravity.md) · [English guide](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/en/agents/antigravity.md)
