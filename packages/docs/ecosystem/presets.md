# 预设目录

预设把一组可复用的技能、规则和命令装进一个 npm 包。先选想复用的内容，再选[插件或项目文件](./plugins.md)交给目标 Agent。

## 官方基础预设 · jue-preset-base

[一键安装到个人目录](../guide/start-with-a-prompt.md)后，在 Codex 选择 `$ai-jue` 或在 Claude Code 输入 `/ai-jue`。例如“把这个项目的 review 和清单给我的其他项目用”。它会按任务选择专项技能。

| 随包技能 | 适合处理 |
| --- | --- |
| `ai-jue` | [描述目标](../guide/start-with-a-prompt.md#ask)，从盘点到验证 |
| `jue-extract` | [发现与提取](../guide/discover-assets.md)、去重、整理草稿 |
| `jue-sync-local` | [本机复用](../guide/user-scope-and-reuse.md)、组合预设、适配不同 Agent |
| `jue-sync-remote` | [分享和跨设备同步](../guide/cross-device-sync.md)、冲突与恢复 |

[只给一个项目安装](../guide/presets.md#install-base)时运行 `npm install -D jue-preset-base`。包内依赖带上 CLI 和 Claude Code、Codex 适配器。完整项目预设还提供九个编码命令，见 [npm 包说明](https://www.npmjs.com/package/jue-preset-base)。

## 团队预设 · 从本地目录到 npm

团队把共用检查清单放在一个包中，每个项目只维护自己的差异。以自建的 `jue-preset-team` 为例，先[创建本地包](../guide/creating-a-preset.md)，再[和基础预设组合](../guide/presets.md#compose)。`base` 是 `jue-preset-base` 的简写，`team` 同理。两者都按[同一套字段和目录约定](../reference/preset-manifest.md)读取。

新会话中让技能同时读出项目要求和团队清单，再决定是否[发布给团队](../guide/local-preset-development.md)。
