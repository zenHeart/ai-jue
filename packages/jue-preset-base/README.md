# jue-preset-base

[English](https://github.com/zenHeart/ai-jue/blob/main/packages/jue-preset-base/README.en.md) · 简体中文

官方预设把四个双语技能和九个编码命令打包为可组合的项目资产。用现有 Agent 资产直接适配时可以从[跨 Agent 入门](https://jue.zenheart.site/guide/getting-started.html)开始。

## 第一次用，先粘贴一段提示词

[复制安装提示词](https://jue.zenheart.site/guide/start-with-a-prompt.html)给 Codex 或 Claude Code。CLI 2.7.0 和基础预设 1.4.0 提供用户级安装器和四个技能。装好后直接说“看看这个项目里哪些技能能带到另一个 Agent，先预览一个”。

## 在空项目使用

在有 `package.json` 的目录预览 Claude Code 将收到的文件，确认后再写入。

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

在新的 Claude Code 会话中输入 `/jue-` 或 `/ai-jue` 查看以下技能。

| 技能 | 用途 |
| --- | --- |
| `jue-extract` | [整理项目中的技能和规则](https://jue.zenheart.site/guide/migration.html) |
| `jue-sync-local` | [跨项目或 Agent 复用](https://jue.zenheart.site/guide/user-scope-and-reuse.html) |
| `jue-sync-remote` | [跨设备恢复](https://jue.zenheart.site/guide/cross-device-sync.html) |
| `ai-jue` | 从资产发现到分享的入口 |

随包命令 · `impl`, `fix`, `review`, `refactor`, `explain`, `test`, `doc`, `optimize`, `security`.

已有团队预设时，在 `ai.config.js` 中配置 `presets: ["base", "team"]`。详见[预设合并示例](https://jue.zenheart.site/guide/presets.html) · [验证 Agent 加载](https://jue.zenheart.site/guide/agent-quickstarts.html)

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
