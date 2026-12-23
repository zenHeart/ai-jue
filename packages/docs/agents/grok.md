# Grok Build

Jue 用同一套能力模型管理项目上下文、规则、命令、技能、子 Agent、Hooks、MCP 和预设。Grok Build 当前接入的是共享 Agent Skills 表面，包括技能目录、正文和附件，因此 Read、Write 和 Artifact 对这部分能力为 Partial。Confirm 为 Unverified，需按下文在使用的客户端中验证。

Grok Build 可以直接读取项目和用户目录中的 `.agents/skills/<名称>/SKILL.md`。和 Codex 同时使用时，只维护一份技能，引用的附件随技能放在一起。

## 开始使用

按[安装指南](../guide/agent-quickstarts.md)完成安装，在新的 Grok 会话里说“使用 jue 技能，列出本项目的技能”。发现同名技能时，先比较正文和附件，再选择维护哪一份。

## 验证 Grok 的共享技能表面

用 `jue apply --adapter grok` 写入当前项目的 Grok 共享技能表面。一个预设可以同时组合项目上下文、规则、命令、技能、子 Agent、Hooks 和 MCP，应用前按目标 Adapter 分别预览生成的原生文件。用 `jue inspect --assets --adapter grok` 盘点项目和用户目录。用 `jue apply --base-skills --scope user --adapter grok` 安装用户级入口。要把项目里的 `review` 技能提升到用户空间，执行 `jue apply --skill review --scope user --adapter grok`。

在本机用 `grok inspect --json` 核对实际加载位置。如果项目技能没有出现，先[核对项目信任状态与加载来源](../guide/agent-quickstarts.md#which-copy)。打开新会话，请 Grok 使用该技能并复述附件中的一行。原始清单只留在本机。要在另一台设备使用，参见[个人同步](../guide/cross-device-sync.md)。
