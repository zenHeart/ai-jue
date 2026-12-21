# Grok Build

Read、Write 和 Artifact 均为 Partial，仅覆盖共享技能目录、正文和附件。Confirm 为 Unverified，需按下文在使用的客户端中验证。

Grok Build 可以直接读取项目和用户目录中的 `.agents/skills/<名称>/SKILL.md`。和 Codex 同时使用时，只维护一份技能，引用的附件随技能放在一起。

## 开始使用

按[安装指南](../guide/agent-quickstarts.md)完成安装，在新的 Grok 会话里说“使用 jue 技能，列出本项目的技能”。发现同名技能时，先比较正文和附件，再选择维护哪一份。

## 验证共享技能

用 `jue apply --adapter grok` 应用当前项目的全部共享技能，范围仅限技能。用 `jue inspect --assets --adapter grok` 盘点项目和用户目录。用 `jue apply --base-skills --scope user --adapter grok` 安装用户级入口。要把项目里的 `review` 技能提升到用户空间，执行 `jue apply --skill review --scope user --adapter grok`。

在本机用 `grok inspect --json` 核对实际加载位置。如果项目技能没有出现，先[核对项目信任状态与加载来源](../guide/agent-quickstarts.md#which-copy)。打开新会话，请 Grok 使用该技能并复述附件中的一行。原始清单只留在本机。要在另一台设备使用，参见[个人同步](../guide/cross-device-sync.md)。
