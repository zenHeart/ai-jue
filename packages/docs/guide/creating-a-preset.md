# 让 Claude Code 和 Codex 共用一套交接规范

团队希望每次交接都附验证结果。有人在 Claude Code 里用命令，有人在 Codex 里调用技能。把规则、交接入口和复核方法放进同一个团队预设（Preset），项目选择适配器（Adapter）生成各自的原生文件。以后只需改一处规则。

已有项目先[预览可以收录的内容](./discover-assets.md)。从零试用时，在空项目旁新建 `team/`，按以下相对路径保存文件。示例用相同的英文内容，便于逐字核对输出。

## 1. 先写交接要求和分工

项目指令说明何时交接，规则约束交接结果，命令提供快捷入口。技能携带检查清单，子 Agent 独立复核。把 `team marker` 换成你们的脱敏检查项即可。

**`package.json`**

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "private": true,
  "files": ["AGENTS.md", "rules", "commands", "skills", "agents", "hooks", "mcp.json"]
}
```

**`AGENTS.md`**

```md
Use the team checklist before handing off a change.
```

**`rules/evidence.md`**

```md
Include the check command and result in every handoff.
```

**`commands/handoff.md`**

```md
Summarize the change using the team checklist.
```

**`skills/review/SKILL.md`**

```md
---
name: review
description: Review a handoff against the team checklist.
---
Read references/team.md and report missing checks.
```

**`skills/review/references/team.md`**

```md
team marker
```

**`agents/verifier.md`**

```md
---
name: verifier
description: Check handoff evidence.
---
Report missing results without modifying files.
```

## 2. 按需加入自动检查和工具连接

Hook 在事件发生时运行命令。这里在会话开始时打印 Node 版本。MCP 配置声明团队手册服务，`.invalid` 是供核对配置的占位地址。**只在空项目测试生成结果**。启动 Agent 前先审查脚本，移除占位服务或换成已批准的端点，凭据留在本机。只想试第一步可跳过这两个文件。

**`hooks/SessionStart/index.json`**

```json
[{"script":"node --version"}]
```

**`mcp.json`**

```json
{"servers":{"handbook":{"type":"http","url":"https://handbook.example.invalid/mcp","scope":"project"}}}
```

从 Claude Code 项目迁移时，先[预览收录](./discover-assets.md)，由适配器转换 `.mcp.json` 中的 `mcpServers`。预设的 `mcp.json` 和项目的 `.agents/mcp.json` 都把服务名写在 `servers` 下，内联配置则写在 `jue.config.js` 的 `mcp.servers` 下。预览提示字段错误时，请先修正来源。

**只想复用手册连接？** 在 `team/` 旁另建空项目，安装 `ai-jue` 和 `ai-jue-adapter-claude`，将下面的内容保存为 `jue.config.js`。引用名称 `handbook` 对应上面文件中的一项服务。

```js
module.exports = {
  extensions: ["ai-jue-adapter-claude"],
  capabilities: { handbook: { type: "mcp", source: "file:../team" } }
}
```

运行 `npx jue apply --adapter claude --dry-run`，应只看到 `.mcp.json`。使用占位地址时停在预览。需要整套交接规范时，继续检查下方的团队包。

## 3. 检查别人会收到什么

在 `team/` 运行 `npm pack --dry-run --ignore-scripts`。核对所有选中的文件和附件，排除个人路径、会话和凭据。`private: true` 适合本地共享。

**首选**[在空项目预览两端差异](./local-preset-development.md)，逐项核对降级提示。要组合别的团队包或引用单项能力，见[预设包约定](../reference/preset-manifest.md)。要增加新的能力类型或 Agent，见[扩展开发](../developer/extensions.md)。
