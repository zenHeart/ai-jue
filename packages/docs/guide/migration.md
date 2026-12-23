# 收录整套项目资产或单个技能

要迁移整套配置，先[预览 Claude Code 来源和目标差异](./discover-assets.md)，逐项核对规则、命令、子 Agent、Hooks 与 MCP。下面的 `--skill review` 限定到单个技能和附件。

对 `/jue` 说“把 Claude Code 的 review 和检查清单放到项目里，供 Codex 使用。同名先比较。”在 Codex 中用 `$jue`。从[示例](./getting-started.md)的两个源文件开始。

1. 预览 `.agents/skills/review/SKILL.md` 和 `references/check.md`。文件已经等价时，直接复用。直接适配生成的副本仍跟随原始来源。
2. 要把项目目录作为维护位置，请在尚未生成副本的项目执行收录。保留原件，核对相同路径的正文和附件。互补附件由你确认后合并，内容冲突先另存或选择来源。
3. 提交项目原创文件。根 `AGENTS.md` 放通用指令。团队成员打开新会话后应能读出 `test marker`。

<details><summary>手动收录并验证</summary>

```bash
npx jue init --from claude --skill review --dry-run
npx jue init --from claude --skill review
npx jue apply --skill review --adapter codex --check
```

</details>

下一步可以[晋升到个人空间](./user-scope-and-reuse.md)或[提取团队预设](./creating-a-preset.md)。

如果脚本依赖 `SKILL.md` 旁的 `package.json` 或读取 `source.tgz` 等归档，共享前先审查内容。收录后，逐个比较原件与 `.agents/skills/review/` 中的文件。再应用到 WorkBuddy 时，核对 `.workbuddy/skills/review/` 下对应文件的字节。用 `--check` 检查文件差异，在新会话中验证 Agent 能读出清单。

在 Agy 中组合收录的资产和基础预设前，先[核对命令和技能是否同名](../agents/antigravity.md)。

## WorkBuddy

在已有 Claude 配置的项目中执行转换，然后在 WorkBuddy 选择该本地文件夹并新建任务。

```sh
npx jue apply --from claude --adapter workbuddy --dry-run
npx jue apply --from claude --adapter workbuddy
npx jue apply --from claude --adapter workbuddy --check
```

桌面任务使用用户作用域的 MCP。先预览将写入的服务与技能。执行后退出并重新打开 WorkBuddy，在「自定义连接器」中核对、信任并启用目标服务，再在新任务中调用工具。

```sh
npx jue apply --from claude --adapter workbuddy --scope user --skip-unsupported --dry-run
npx jue apply --from claude --adapter workbuddy --scope user --skip-unsupported
npx jue apply --from claude --adapter workbuddy --scope user --skip-unsupported --check
```
