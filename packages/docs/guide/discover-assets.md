# 找出值得复用的资产

要迁移整套项目配置，先用 `jue inspect --assets` 找 Agent 标记和技能，再用下面的 `init --from claude --dry-run` 读取指令、规则、命令、技能、子 Agent、Hook 和 MCP 配置。对比目标的 `apply` 预览，按[交接规范示例](./local-preset-development.md)核对转换和遗漏。

[安装 Jue](./start-with-a-prompt.md) 后，对 `/jue`（Codex 中用 `$jue`）说“这个项目有什么技能能换个 Agent 用？推荐一个，列出附件”。要从经验中提取，可以加一句“从本机历史会话里找反复做的检查，先给脱敏草稿”。

Jue 先匹配当前项目。项目没有匹配会话时，再查从个人主目录启动的会话。保存前核对建议的范围和文件清单。

<details><summary>手动发现步骤和本地会话读取范围</summary>

```bash
jue inspect --assets
jue inspect --assets --sessions
```

项目同时有多套配置时，用 `jue inspect --assets --adapter agy` 指明当前 Agent，检查输出中的 `active` 是否为 `antigravity`。用 `--adapter claude-code` 时，`active` 为 `claude`。这一步只盘点来源，目标能接收哪些能力请看 `apply --dry-run`。

CLI 读取项目和用户目录的标记及技能名称。发现另一个 Agent 的配置时，技能会询问是否一并适配。用户目录写入和远程发布要单独授权。

会话分析只在本机按需进行。根据 Codex 与 Claude Code 记录中的工作目录匹配当前项目及子目录。项目无匹配时查找在主目录启动的个人会话。其他项目和归属不明的记录排除。输出包含范围、计数、预定义主题和技能重名提示。每个客户端最多检查 64 份记录，每份只读取前 64 KiB，`partial` 表示结果可能不全。

重复主题只是线索。由当前 Agent 根据已验证的步骤整理草稿，默认项目来源为 `.agents/skills/`，个人来源为 `~/.agents/skills/`。确认后再保存正文和已审查的附件。原始对话留在本机。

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

第一次预览列出可收录的文件和冲突，第二次列出 Codex 待变更的文件。只有根目录 `CLAUDE.md` 时，检查预览中的 `AGENTS.md`。写入后，选一句原文在目标文件里核对。项目指令和 `@文件` 引用应位于项目内。遇到越界提示时，将可共享的内容整理成项目内文件并更新引用。已有插件清单或根目录插件组件时，先核对预览是否选中了预期来源。

规则只适用于部分文件时，收录后先核对适用范围。例如，比较 `.claude/rules/evidence.md` 中的 `paths` 和 `.agents/rules/evidence.md` 中的 `globs`。命令和子 Agent 也要核对正文和文件顶部的 YAML 字段。即使只有字段不同，也先保留两份原件，确认取舍后再收录。

如果项目用 `extensions` 指定了可信包，请把来源和目标都列进去。上面的预览用到 `ai-jue-adapter-claude` 和 `ai-jue-adapter-codex`。迁移自定义能力时，先确认目标提供对应映射，写入后再核对实际字段。详见[扩展选择](../reference/extension-api.md)。

在 `--from` 后填写一个来源名称，例如 `--from claude`。首次收录时，如果项目已有不同的 `AGENTS.md`，先比较两份指令并保留需要的内容。解决冲突后再运行收录命令创建 `jue.config.js`。

用 `--from codex`、`--from antigravity` 或 `--from openclaw` 收录同一份手写 `AGENTS.md` 时，Jue 保留原文件及末尾换行。Agy 项目中的规则和子 Agent 与收录目录共用文件。元数据和正文相同时，保留原件。若预览列出触发条件、正文或托管区块差异，先核对来源。

要把收录后的文件交给 Jue 维护并适配到 Codex，预览后运行 `jue init --from claude --adapter codex --yes`。缺少默认预设时用 `npm install -D jue-preset-base` 补齐。再用 `jue apply --dry-run` 查看组合结果。已有配置会保留，请自行核对目标。若之前收录时选错了包，保留原件，修正 `extensions` 中的包名和 `targets` 中的 Adapter 配置键，再次预览。

明确指定 `--from` 读取整个项目时，找不到可用内容会以退出码 `1` 停止。回到项目根目录运行 `jue inspect --assets`，核对来源和文件内容后重试。已有相同内容时，重复收录会提示已一致，直接适配的 `--check` 返回 `0`。

## 我只想收录一个个人技能

```bash
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

第一条列出用户技能名称，用其中一个替换 `review`。第二条返回 `files` 和 `conflicts`。读 Codex 用户技能时将 `claude` 换成 `codex`。

检查附件中的凭据、私人路径和业务数据。只把审查过的通用部分带到共享范围。接下来可以[直接适配](./getting-started.md)、[沉淀整个项目的可识别资产](./migration.md)或[收录所选个人技能](./user-scope-and-reuse.md#capture)。

</details>
