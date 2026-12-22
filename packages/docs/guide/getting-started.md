# 把 Claude Code 技能直接用到 Codex

首次使用可先[粘贴提示词安装 Jue](./start-with-a-prompt.md)，在所有项目中使用。

在同一项目中换 Agent，先验证一个带附件的技能。Jue 会读取来源项目中能识别的资产，预览让你看清这次会写入哪些文件。

在 Claude Code 输入 `/jue`，在 Codex 选择 `$jue`，说“把 Claude 的 review 和附件给 Codex 用，保留原件，先预览”。核对路径、确认写入后，新开 Codex 会话，请 review 读出清单里的标记。

<details><summary>手动复现实例</summary>

## 1. 选一个技能

推荐 Node.js 22.12+ 和 npm。在有 `package.json` 的项目根目录操作。想复现实例，可以在空目录运行 `npm init -y`，再创建下面两个文件。已有技能时直接用自己的名称与附件。

`.claude/skills/review/SKILL.md`

```md
---
name: review
description: Read the project checklist
---
Read references/check.md and return the marker.
```

`.claude/skills/review/references/check.md`

```text
test marker
```

## 2. 预览目标

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

在这个空白示例中，预览应只创建下面两个文件。已有项目请检查完整清单，尤其是脚本、Hooks 和 MCP 配置。

```text
.agents/skills/review/SKILL.md
.agents/skills/review/references/check.md
```

## 3. 写入并在新会话验证

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

`--check` 返回 0 表示目标文件与预期一致。在该目录启动新的 Codex 会话，输入 `$` 找到项目下的 `review`，选择它并要求读出附件标记。示例的预期回答是 `test marker`。找不到时先核对[工作目录、技能来源与加载状态](./agent-quickstarts.md)。

## 4. 更新原件

把 `.claude/skills/review/references/check.md` 中的文字改成 `test marker v2`。再次预览，预期只有 `.agents/skills/review/references/check.md` 变化。再次应用并检查。新开 Codex 会话，只问“清单里的标记是什么？”，再把回答与原件中的新文字比对。

</details>

直接适配后，继续在 Claude 源目录维护。要把技能交给另一个项目维护，可以[收录为项目原件](./migration.md)。要复用团队维护的技能，参阅[组合预设](./presets.md)。
