# 选择来源和覆盖顺序

已有标准技能可以直接复用。需要[组合预设](./presets.md)时添加 `jue.config.js`。`"base"` 是 npm 包 `jue-preset-base` 的简写。

每个预设先读递归依赖，再按声明顺序组合 `presets`。接着读取显式 `capabilities`、项目 `.agents/` 原创资产、根 `AGENTS.md` 用户正文，最后应用 `jue.config.js` 内联字段。对象按键合并，标量和数组取后者，通用指令按序追加。内联正文覆盖会保留继承的附件。独立来源同名且内容不同，先选择维护位置。

只同步技能时，省略 `hooks`、`rules`、`commands` 和 `agents`，并检查预设是否也只提供技能。空的来源目录会跳过。显式声明这些字段时，Claude Code 会按整组同步对应的 Markdown 文件，Claude Code 和 Codex 会替换各自的 Hooks 配置。即使写成 `{}` 也可能清空对应内容。先用 `--dry-run` 核对删除和更新项。

## 配置和目标在两个目录

在目标项目运行以下命令。把 `../project` 替换为已安装依赖的来源项目。配置、预设和 `.agents/` 从来源解析，Claude Code 文件写入当前目录。

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```

## 在 VS Code 运行项目命令

在已信任的本地项目中打开命令面板。仓库的 VS Code 扩展优先使用项目安装的 `ai-jue`，空白项目使用扩展自带的版本。请确保 VS Code 能在 `PATH` 中找到 Node.js。

1. 运行 **ai-jue: Initialize**，在任务终端选择预设和安装方式，检查生成的 `jue.config.js`。
2. 运行 **ai-jue: Apply Configuration**，核对终端列出的目标文件。
3. 运行 **ai-jue: Check Updates** 检查差异。该命令执行 `apply --check`，退出码 3 表示存在待应用的变更。
