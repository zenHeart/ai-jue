# 在项目与用户目录间复用技能

对 `/jue`（Codex 中用 `$jue`）说“把项目里的 review 技能放到我的 Claude Code 个人目录，保留附件，同名先比较”。

在另一个项目新开会话，让 review 读出标记。需要分享给同事时，再让 Jue 把个人技能收进这个项目，提交项目原件。

<details><summary>手动操作步骤</summary>

从[已收录技能的项目](./migration.md)开始。

```bash
npx jue apply --skill review --adapter claude --scope user --dry-run
```

确认后写入，再从另一个项目打开新会话，检查技能来自 `~/.claude/skills/review/`，并读取 `references/check.md`。

```bash
npx jue apply --skill review --adapter claude --scope user
npx jue apply --skill review --adapter claude --scope user --check
```

## 从用户目录收录一个项目副本 {#capture}

在目标项目安装 CLI 和来源适配器，列出个人技能后选择一个。Claude Code 和 Codex 都支持按名称收录。

```bash
npm install -D ai-jue ai-jue-adapter-claude
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

核对 `files` 和 `conflicts`。同名文件有差异时先手动比较并处理。确认后收录到 `.agents/skills/review/`，个人目录原件保留。

```bash
npx jue init --from claude --scope user --skill review
```

```bash
npx jue apply --skill review --adapter claude --scope project --dry-run
npx jue apply --skill review --adapter claude --scope project
npx jue apply --skill review --adapter claude --scope project --check
```

在项目中新开会话，核对同名技能的实际路径。跨设备使用时，[选择要发布的个人技能](./cross-device-sync.md)。

</details>
