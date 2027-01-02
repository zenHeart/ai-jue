# 插件与适配器

适配器读取 Agent 的原生文件，也将[团队预设](./presets.md)生成项目文件、插件或包。[比较同一条规则和命令](../guide/local-preset-development.md)在不同目标中的位置。先确认目标、作用域和交付格式，再检查转换警告。

[Grok Build](../agents/grok.md) 和 Codex 直接共用 `.agents/skills`。只需安装一次，两个客户端都能读取技能和附件。

## 按目标选择

下表中间列是供 Jue 使用的 npm 包。右列是该适配器可生成的分发格式，点击 Agent 名称查看安装和验证细节。

| 目标 | 适配器 | 分发格式 |
| --- | --- | --- |
| [Claude Code](../agents/claude-code.md) | `ai-jue-adapter-claude` | `plugin` · `.claude-plugin/plugin.json` |
| [Codex](../agents/codex.md) | `ai-jue-adapter-codex` | `plugin` · `.codex-plugin/plugin.json` |
| [Grok Build](../agents/grok.md) | `ai-jue-adapter-grok` | `project` · `.agents/skills`（仅技能与附件；原生消费待验证） |
| [Antigravity / Agy](../agents/antigravity.md) | `ai-jue-adapter-antigravity` | `plugin` · `plugin.json` |
| [Hermes](../agents/hermes.md) | `ai-jue-adapter-hermes` | `skill-plugin` · `plugin.yaml` |
| [OpenClaw](../agents/openclaw.md) | `ai-jue-adapter-openclaw` | `compatible-bundle` |
| [WorkBuddy](../guide/migration.md#workbuddy) | `ai-jue-adapter-workbuddy` | `.workbuddy/` · `.codebuddy/` · MCP |

## 预览一个 Codex 插件

在[配置好 Codex 的项目](../guide/migration.md)里运行，先核对清单、技能和附件。确认目标后去掉 `--dry-run`。

```bash
npx jue apply --adapter codex --artifact plugin --dry-run
```

在目标 Agent 安装后，新开会话并让技能读出一个已知附件。要接入其他 Agent，参阅[开发适配器](../developer/extensions.md)。

## VS Code 扩展

装好 [ai-jue 扩展](https://github.com/zenHeart/ai-jue/tree/main/packages/vscode-extension)后，在命令面板选择 **ai-jue: Manage Personal Skill Sync**，绑定私有仓并选择 Agent。点击状态栏 **AI-Jue** [接收更新](../guide/cross-device-sync.md)。
