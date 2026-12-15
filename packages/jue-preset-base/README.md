# jue-preset-base

[English](https://github.com/zenHeart/ai-jue/blob/main/packages/jue-preset-base/README.en.md) · 简体中文

官方预设把四个双语技能和九个编码命令打包为可组合的项目资产。用现有 Agent 资产直接适配时可以从[跨 Agent 入门](https://jue.zenheart.site/guide/getting-started.html)开始。

## 第一次用，先粘贴一段提示词

在 Codex 或 Claude Code 粘贴下面一段。可以从空目录开始。

```text
请为当前用户安装 Jue 和当前 Codex 或 Claude Code 的基础技能。先识别系统和当前 Agent，下载并检查对应脚本。
macOS 或 Linux 用 https://jue.zenheart.site/install.sh，传入 codex 或 claude 和 zh。Windows 用 https://jue.zenheart.site/install.ps1，传入 -Agent codex 或 -Agent claude 和 -Lang zh。
允许补齐用户级 Node.js、npm 并将 jue 加入 PATH。保留项目文件和已有技能，同名差异先展示。用新终端或用户安装路径验证 jue --version 和四个技能。
回到当前目录运行 jue inspect --assets，推荐一项能复用的技能和验证方法。没有候选就请我示范一次。读取历史、安装到其他 Agent、安装系统工具、发布或开启后台同步前先问我。
```

新开会话，选择 `$ai-jue`（Codex）或 `/ai-jue`（Claude Code），说“找一个值得复用的技能，先给我看预览”。

[终端安装](https://jue.zenheart.site/guide/start-with-a-prompt.html#terminal) · [日常用法](https://jue.zenheart.site/guide/start-with-a-prompt.html#ask) · [预设](https://jue.zenheart.site/ecosystem/presets.html) · [插件](https://jue.zenheart.site/ecosystem/plugins.html)

## 在空项目使用

在有 `package.json` 的目录预览 Claude Code 将收到的文件，确认后再写入。

```bash
npm install -D jue-preset-base
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

用 `/ai-jue` 说明目标，它会按需选择下列专项技能。

| 技能 | 用途 |
| --- | --- |
| `jue-extract` | [整理项目中的技能和规则](https://jue.zenheart.site/guide/migration.html) |
| `jue-sync-local` | [跨项目或 Agent 复用](https://jue.zenheart.site/guide/user-scope-and-reuse.html) |
| `jue-sync-remote` | [跨设备恢复](https://jue.zenheart.site/guide/cross-device-sync.html) |
| `ai-jue` | 从资产发现到分享的入口 |

随包命令 · `impl`, `fix`, `review`, `refactor`, `explain`, `test`, `doc`, `optimize`, `security`.

已有团队预设时，在 `ai.config.js` 中配置 `presets: ["base", "team"]`。详见[预设合并示例](https://jue.zenheart.site/guide/presets.html) · [验证 Agent 加载](https://jue.zenheart.site/guide/agent-quickstarts.html)

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
