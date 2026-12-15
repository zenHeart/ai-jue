# 找出值得复用的资产

使用 `--assets` 和 `--sessions` 前先[安装 Jue](./start-with-a-prompt.md)。

先找一个你能验证结果的技能。比如 `review` 读取一份项目检查清单，换 Agent 后也应该能找到这份清单。记录它的名称、所在目录和一个无敏感信息的附件内容。

## 让当前 Agent 先找线索

在装有新版基础预设的项目里使用 `ai-jue`，例如“把我在这个项目反复做的检查整理成技能，也给 Claude Code 用，先预览”。只盘点文件时运行第一条。用户要求从历史经验提炼时运行第二条。

```bash
jue inspect --assets
jue inspect --assets --sessions
```

`--adapter codex` 可明确当前 Agent。CLI 读取项目和用户目录的标记及技能名称。发现另一个 Agent 的配置时，技能会询问是否一并适配。用户目录写入和远程发布要单独授权。

会话分析只在本机按需进行。根据 Codex 与 Claude Code 记录中的工作目录匹配当前项目及子目录。项目无匹配时查找在主目录启动的个人会话。其他项目和归属不明的记录排除。输出包含范围、计数、预定义主题和技能重名提示。每个客户端最多检查 64 份记录，每份只读取前 64 KiB，`partial` 表示结果可能不全。

重复主题只是线索。由当前 Agent 根据已验证的步骤整理草稿，默认项目来源为 `.ai/skills/`，个人来源为 `~/.ai-jue/.ai/skills/`。确认后再保存正文和已审查的附件。原始对话留在本机。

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
