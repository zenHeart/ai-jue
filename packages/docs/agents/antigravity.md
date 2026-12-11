# Antigravity / Agy

使用 `antigravity` 适配器可以把同一份预设应用到项目、个人配置或 Agy 插件。项目组件写入 `.agents/`，个人组件写入 `~/.gemini/config/`，插件组件与 `plugin.json` 放在同一目录。

## 应用到项目

在配置了 Jue 预设的项目根目录运行以下命令。先查看将要写入的文件，再应用修改。

```bash
npm install -D ai-jue ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
npx jue apply --adapter antigravity
```

要预览个人配置，运行 `npx jue apply --adapter antigravity --scope user --dry-run`。确认路径后，去掉 `--dry-run` 即可写入。

| 预设能力 | Agy 使用的文件 |
| --- | --- |
| context | 项目根目录下的 `AGENTS.md`，个人上下文写入 `~/.gemini/AGENTS.md` |
| rules | `rules/*.md`，使用 frontmatter 的 `trigger` 字段 |
| commands | 转为 `skills/<name>/SKILL.md`，在 Agy 中作为技能使用 |
| skills | `skills/<name>/SKILL.md` |
| agents | `agents/<name>.md` |
| hooks | `hooks.json` 中按事件命名的分组 |
| mcp | `mcp_config.json` 中的 `mcpServers` |

项目配置的自动确认状态为 `unconfirmed`。在 Agy 中打开该工作区，调用刚生成的技能，核对结果。MCP 凭据使用运行时变量引用，例如 `${AGY_TOKEN}`。

## 生成插件并在 Agy 中安装

在资产仓的 Jue 配置中设置插件名称和版本。

```json
{
  "targets": { "antigravity": { "artifact": "plugin" } },
  "tools": {
    "antigravity": {
      "pluginManifest": {
        "name": "my-jue-plugin",
        "version": "0.1.0"
      }
    }
  }
}
```

在独立的输出目录下运行以下命令，将 `/path/to/asset-repo` 换成资产仓路径。插件安装会写入当前用户的 Agy 配置。

```bash
npx jue apply --adapter antigravity --config /path/to/asset-repo --artifact plugin
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

在列表中核对实际插件名、技能名和 `enabled: true`。适配器生成插件时也会在隔离的 HOME 中执行严格校验。

## 官方文档

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
