# 在项目与用户目录间复用技能

## 只带走一个技能

使用[用户级安装器](./start-with-a-prompt.md)后，先预览收录项目技能，确认后去掉 `--dry-run` 保存。再预览给 Codex 跨项目使用，确认后写入，最后把 `--dry-run` 换成 `--check` 核对文件。

```bash
jue init --from claude --skill review --dry-run
jue apply --skill review --adapter codex --scope user --dry-run
```

第一条加 `--destination user` 可把来源保存到 `~/.ai-jue/.ai/skills/`，随后第二条加 `--config "$HOME/.ai-jue"`。只给当前项目用时去掉 `--scope user`。同名差异需要先审查。下方整套配置流程适用于整体管理的项目。

同事要随仓库拿到技能，选择项目范围。自己在多个项目都要用，选择用户范围。只在另一个项目使用一次，可以从那里[指定来源目录](./configuration-guide.md)，保持个人目录不变。

## 从项目提升到本机用户目录

在[已配置的来源项目](./migration.md)运行预览。`--scope user` 改变写入位置，处理的是该目标的整套配置。逐项检查新增、更新和删除，特别留意其他技能、命令、Hooks 和个人设置。只希望带走一部分时，先在独立来源目录整理好范围。

```bash
npx jue apply --adapter claude --scope user --dry-run
```

确认后写入，再从另一个项目打开新会话，检查技能来自 `~/.claude/skills/review/`，并读取 `references/check.md`。

```bash
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

## 从用户目录收录一个项目副本 {#capture}

在目标项目安装 CLI 和来源适配器，列出个人技能后选择一个。Claude Code 和 Codex 都支持按名称收录。

```bash
npm install -D ai-jue ai-jue-adapter-claude
npx jue init --from claude --scope user --dry-run
npx jue init --from claude --scope user --skill review --dry-run
```

核对 `files` 和 `conflicts`。同名文件有差异时先手动比较并处理。确认后收录到 `.ai/skills/review/`，个人目录原件保留。

```bash
npx jue init --from claude --scope user --skill review
```

已有配置的项目可直接执行下方预览。新项目先按[官方预设示例](./presets.md#install-base)初始化配置，核对完整预设内容。

```bash
npx jue apply --adapter claude --scope project --dry-run
npx jue apply --adapter claude --scope project
npx jue apply --adapter claude --scope project --check
```

在项目中新开会话，核对同名技能的实际路径。跨设备使用时，[选择要发布的个人技能](./cross-device-sync.md)。
