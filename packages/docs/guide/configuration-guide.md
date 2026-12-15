# 选择来源和覆盖顺序

已有标准技能可以直接复用。需要[组合预设](./presets.md)时添加 `jue.config.js`。`"base"` 是 npm 包 `jue-preset-base` 的简写。

每个预设先读递归依赖，再按声明顺序组合 `presets`。接着读取显式 `capabilities`、项目 `.agents/` 原创资产、根 `AGENTS.md` 用户正文，最后应用 `jue.config.js` 内联字段。对象按键合并，标量和数组取后者，通用指令按序追加。内联正文覆盖会保留继承的附件。独立来源同名且内容不同，先选择维护位置。

## 配置和目标在两个目录

在目标项目运行以下命令。把 `../project` 替换为已安装依赖的来源项目。配置、预设和 `.agents/` 从来源解析，Claude Code 文件写入当前目录。

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```
