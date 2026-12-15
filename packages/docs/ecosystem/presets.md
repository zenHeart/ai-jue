# 预设目录

预设把一组可复用的技能、规则和命令装进一个 npm 包。先选想复用的内容，再选[插件或项目文件](./plugins.md)交给目标 Agent。

## 官方基础预设 · jue-preset-base

[安装](../guide/start-with-a-prompt.md)后只用一个 `jue` 技能。Codex 中选择 `$jue`，Claude Code 中输入 `/jue`，说出目标即可。技能按需读取[发现与提取](../guide/discover-assets.md)、[本机复用](../guide/user-scope-and-reuse.md)或[跨设备同步](../guide/cross-device-sync.md)的步骤。

包内包含 CLI 和这两个适配器。项目[组合完整预设](../guide/presets.md#install-base)时还会加载项目指令和九个命令。

## 团队预设 · 从本地目录到 npm

团队把共用检查清单放在一个包中，每个项目只维护自己的差异。以自建的 `jue-preset-team` 为例，先[创建本地包](../guide/creating-a-preset.md)，再[和基础预设组合](../guide/presets.md#compose)。`base` 是 `jue-preset-base` 的简写，`team` 同理。两者都按[同一套字段和目录约定](../reference/preset-manifest.md)读取。

新会话中让技能同时读出项目要求和团队清单，再决定是否[发布给团队](../guide/local-preset-development.md)。
