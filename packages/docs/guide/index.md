# 你想复用什么？

先[复制安装提示词](./start-with-a-prompt.md)。在新会话选择 `$jue`（Codex）或 `/jue`（Claude Code），接着说[你想做的事](./start-with-a-prompt.md#ask)。

| 我手上有 | 从这里开始 | 完成后能看到什么 |
| --- | --- | --- |
| 团队的指令、规则、命令、技能、子 Agent、Hooks 和 MCP | [创建一份团队预设](./creating-a-preset.md) | [对照两端输出](./local-preset-development.md)，明确哪些要单独配置 |
| 一个用过几个 Agent 的项目 | [找出可复用的资产](./discover-assets.md) | 能辨认出来源文件、目标路径和附件 |
| 一个已有的 Agent 能力 | [直接给另一个 Agent 用](./getting-started.md) | 目标 Agent 在当前项目发现等价能力 |
| 多个 Agent 要长期共用的内容 | [沉淀到项目](./migration.md) | 一份可以提交、评审和更新的 `.agents/` |
| npm 上的通用预设和本地团队规范 | [组合预设和项目资产](./presets.md) | 同名技能采用项目正文，保留团队附件 |
| 一个空项目 | [安装官方预设](./presets.md#install-base) | 在新会话中调用 jue |
| 多个项目共用的个人能力 | [在项目与用户目录间复用](./user-scope-and-reuse.md) | 在其他项目使用，或选一项能力收回项目 |
| 第二台电脑 | [通过私有 Git 仓同步](./cross-device-sync.md) | 两端读到同一版本的附件 |

第一次使用可以从[一个带附件的技能](./getting-started.md)跑起，也可以直接[创建一份包含多种能力的团队预设](./creating-a-preset.md)。已经生成文件时，直接[核对 Agent 实际加载的路径](./agent-quickstarts.md)。
