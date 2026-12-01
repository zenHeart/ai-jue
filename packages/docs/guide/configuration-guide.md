# 项目配置指南

大多数项目从 Preset、Extension 和目标 Artifact 开始。完整的日常任务路径见
[日常使用手册](./daily-workflows.md)。

```js
export default {
  presets: ["base", "team"],
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
  ],
  targets: {
    "claude": { artifact: "plugin" },
    codex: { artifact: "plugin" },
    openclaw: { artifact: "workspace" },
    hermes: { artifact: "workspace" }
  }
};
```

完整字段见 [项目配置 Reference](../reference/project-config.md)。

## 1. 何时增加配置

- 复用能力集合：`presets`。
- 引用单个共享/第三方能力：`capabilities`。
- 选择目标交付形态：`targets.<target>.artifact`。
- 显式信任并加载 Extension：`extensions`。
- 保留目标私有配置：`tools.<target>`。
- 项目最高优先级公共能力：内联 Canonical 字段。

不要用项目配置复制 Preset 正文，也不要在 `tools` 中重新表达已有 Canonical。

`presets` 里的每一项都是 npm 包名，来源由消费项目的 `package.json` 依赖
声明决定；本地开发未发布的 Preset 见 [本地开发 Preset](local-preset-development.md)。

`extensions` 里的每一项也是 npm 包名。Extension 提供 Adapter 和可选的
Extension-owned Capability registry；安装依赖不会自动授予它读取或写入项目的权限。
目标由 `targets` 选择，`apply` 只加载配置边界内的 Extension。

## 2. 自动选择

`artifact: "auto"` 使用 Adapter 的稳定默认 Artifact。Plugin、compatible-bundle
或 skill-plugin 等非默认形态通过 `artifact` 或 `--artifact` 显式选择。

自动发现不能隐式执行 install、enable、update、reload 或用户级写入。

## 3. 迁移

```bash
jue apply --adapter codex --dry-run
jue apply --adapter codex
jue apply --adapter codex --check
```

所有 `degraded`、`unsupported` 和 `blocked` 必须在写入
前可见。详情见 [跨 Agent 迁移](migration.md)。
