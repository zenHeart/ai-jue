# ai-jue-adapter-grok

简体中文 · [English](README.en.md)

通过 ai-jue 的公开 Extension 协议将 Canonical 技能映射到 Grok Build 的原生技能目录，并支持反向读取。

- 项目技能目录：`.agents/skills/`。
- 用户技能目录：`~/.agents/skills/`。
- 技能正文和附件随同转换；共享目录的读取不授予更新、接管或删除权限。
- `.grok/skills/` 中的原件可供只读盘点，保持原件不变。

本适配器的合同覆盖技能文件；规则、命令、子 Agent、Hooks 和 MCP 不在当前支持范围内。使用 `jue apply --dry-run` 预览目标变更、`jue apply --check` 检查文件差异。文件合同通过不代表 Grok 已在新会话中加载技能，原生调用需独立确认。
