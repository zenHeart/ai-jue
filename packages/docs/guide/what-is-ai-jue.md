# 为什么用 Jue？

同事在 Claude Code 用命令交接，你在 Codex 也需要同样的规则、复核人和工具连接。应该维护哪些文件？团队改了要求，哪些地方要跟着更新？

1. **发现**已有 Agent 文件，[预览收录](./discover-assets.md)，找到原件和维护者。
2. **组装**指令、规则、命令、技能、子 Agent、Hooks 与 MCP 配置，做成[团队预设](./creating-a-preset.md)。项目差异留在 `jue.config.js`。
3. **适配**到每个 Agent。适配器（Adapter）负责读写各端原生格式。[对照输出](../agents/index.md#outputs)，例如 Claude 的规则会并入 Codex 指令。写入前逐项核对降级提示。
4. **同步**项目变更时，提交项目原件和预设依赖锁，各设备更新后重新预览、应用。[个人同步](./cross-device-sync.md)传递选定的技能和附件。

要接入新目标或新的能力类型，可以通过[扩展（Extension）](../developer/extensions.md)提供适配器，或注册带命名空间的能力并声明校验、加载和合并方式。分享前先验证哪些适配器能消费它。

## 一份技能如何复用

1. [发现](./discover-assets.md) · 找出项目或个人目录中的技能，预览目标会收到哪些文件。
2. [沉淀](./migration.md) · 将要长期维护的内容放进 `.agents/`，和代码一起评审。只想试用时可以[直接转换](./getting-started.md)。
3. [组合](./presets.md) · 把可复用的一组资产打包成预设（Preset）。本地目录和 npm 包遵循同一套目录与字段约定，项目只写自己的差异。
4. [验证](./agent-quickstarts.md) · 适配器（Adapter）在 Jue 的通用格式与具体 Agent 之间转换。先看文件差异，再在目标会话核对技能和附件。
