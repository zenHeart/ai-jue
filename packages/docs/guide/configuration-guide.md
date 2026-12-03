# 项目配置指南

大多数项目只需要 Preset、Extension 和目标 Artifact。配置入口统一为
`ai.config.js`；ESM 项目使用 `export default`，其他项目使用 `module.exports`。

```js
export default {
  presets: ["base", "team"],
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
  ],
  targets: {
    claude: { artifact: "project" },
    codex: { artifact: "project" },
    openclaw: { artifact: "workspace" },
    hermes: { artifact: "workspace" },
  },
};
```

每个 `targets` 条目都应出现在 `extensions` 中，或由已安装 Adapter 的自动发现
解析。完整字段见[项目配置 Reference](../reference/project-config.md)。

## 1. 何时增加配置

- 复用能力集合：`presets`。
- 引用单个共享或第三方能力：`capabilities`。
- 显式信任并加载 Extension：`extensions`。
- 选择目标与 Artifact：`targets.<target>.artifact`。
- 选择项目或用户空间：`targets.<target>.scope`。
- 设置不支持能力策略：`targets.<target>.onUnsupported`。
- 保留目标私有配置：`tools.<target>`。
- 项目最高优先级公共能力：内联 Canonical 字段。

`presets` 和 `extensions` 的每一项都是 npm 包名，来源由消费项目的 `package.json`
依赖声明决定。安装依赖不会自动授予 Extension 执行权限；`extensions` 是显式信任
边界。

## 2. 自动选择 Artifact

`artifact: "auto"` 使用 Adapter 的稳定默认 Artifact。Plugin、compatible-bundle
或 skill-plugin 等非默认形态通过 `artifact` 或 `--artifact` 显式选择。

```bash
npx jue apply --adapter codex --artifact plugin --dry-run
```

自动选择不会隐式执行 install、enable、update、reload 或用户级写入。

## 3. 外部资产仓库

`--config` 接受配置文件或资产仓库目录：

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue inspect --config /path/to/asset-repo --extension ai-jue-adapter-codex --diagnostics
```

Preset、`.ai/`、Capability 与 lock 从配置根解析，Artifact 仍写入当前项目或
`--scope user` 的用户根。

## 4. 多目标容错

默认 `onUnsupported: "error"`。需要显式跳过静态不支持能力时：

```js
export default {
  targets: {
    hermes: { artifact: "workspace", onUnsupported: "skip" },
  },
};
```

CLI `--skip-unsupported` 可为一次执行临时开启相同策略。跳过的能力名称和数量会
打印为结构化告警；其他错误仍失败。

## 5. 验证

```bash
npx jue apply --all --dry-run
npx jue apply --all --check
npx jue apply --all
```

所有降级、不支持或阻塞项必须在写入前可见。详情见[跨 Agent 迁移](migration.md)。
