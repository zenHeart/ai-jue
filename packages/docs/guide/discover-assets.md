# 找出值得复用的资产

先找一个你能验证结果的技能。比如 `review` 读取一份项目检查清单，换 Agent 后也应该能找到这份清单。记录它的名称、所在目录和一个无敏感信息的附件内容。

## 先分清来源

| 在哪里用到它 | Claude Code | Codex |
| --- | --- | --- |
| 当前项目 | `.claude/skills/` | `.agents/skills/` |
| 多个项目 | `~/.claude/skills/` | `~/.agents/skills/` |

在项目根目录检查 `SKILL.md`、它引用的相对路径和脚本。规则可以从 `.claude/rules/` 开始找，上下文可以看 `CLAUDE.md` 或 `AGENTS.md`。同名技能在多个位置出现时，先从 Agent 的技能详情核对实际路径，再决定保留哪份。

## 项目里有哪些内容可以带走？

在有 `package.json` 的项目中安装 CLI 和两端的适配器。以下预览读取 Claude Code 项目。

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --dry-run --yes
npx jue apply --from claude --adapter codex --dry-run
```

第一次预览给出可提取的文件数和冲突，第二次列出 Codex 待变更的文件。目标已经一致时，第二次可以是零变更。Claude 适配器 2.3.0 通过 `.claude/` 识别项目布局，只有根 `CLAUDE.md` 的项目可先创建空的 `.claude/`。

## 我只想收录一个个人技能

```bash
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

第一条列出用户技能名称，用其中一个替换 `review`。第二条返回 `files` 和 `conflicts`。读 Codex 用户技能时将 `claude` 换成 `codex`。

检查附件中的凭据、私人路径和业务数据。只把审查过的通用部分带到共享范围。接下来可以[直接适配](./getting-started.md)、[沉淀整个项目的可识别资产](./migration.md)或[收录所选个人技能](./user-scope-and-reuse.md#capture)。
