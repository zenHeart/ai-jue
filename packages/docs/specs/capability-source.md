# 外部 Capability 引用规范

```js
export default {
  capabilities: {
    review: { source: "file:./vendor/review", type: "skill" }
  }
};
```

Preset 在 `package.json#ai.capabilities` 使用相同引用形状。

使用 `type: "mcp"` 时，按引用名从 `mcp.json` 选择一项服务，缺少该文件时读取 `package.json`。服务可声明本地命令 `command` 或远程地址 `url`。已有服务表时须核对名称。仅提供 `bin` 且没有声明 MCP 的包使用默认 `npx` 命令。[预览单个连接](../guide/creating-a-preset.md)。

| 字段 | 必需 | 含义 |
| --- | --- | --- |
| `source` | 是 | `file:`、精确 `npm:`、固定的公开 `github:` |
| `type` | 是 | 内置类型（`skill`、`agent`、`command`、`rule`、`hook`、`mcp`）或已注册的命名空间类型 |
| `ref` | GitHub 条件必需 | 冻结时使用完整提交 SHA |
| `path` | 否 | 来源内安全相对路径 |
| `integrity` | 否（远程来源推荐） | Subresource Integrity 摘要（如 `sha256-<base64>`），声明时校验归档字节 |

在 `github:` 上，Jue 匿名读取公开归档。私有来源优先使用[已安装的直接依赖](../guide/local-preset-development.md#private-preset)。

精确 `npm:<name>@<version>` 先查看声明该引用的 Preset（或项目）`package.json`
是否把 `<name>` 列为直接依赖。若是，则从该包目录做 Node 包解析，核验已安装
包的 `name` 与精确 `version`，再应用 `path`。未安装或没有直接依赖时，回退到
现有精确版本 `npm pack`。`npm:file:<archive.tgz>` 与 `file:` 行为不变。

嵌套 Preset 从其父 Preset 包目录解析，不依赖进程 cwd。

每个引用选择一项能力，组合多项能力时使用 Preset。对于 `team/badge` 这样的命名空间类型，项目先声明[受信 Extension](../reference/extension-api.md)。Jue 用它注册的加载器读取内容，按其 Schema 校验值，合并时使用对应的合并函数。请核对目标 Adapter 对该类型的映射。来源目录仅提供数据。

`skill` 来源以 `SKILL.md` 为主文档，并保留 `references/`、`scripts/`、
`assets/` 及其他根相对 sidecar 的路径和字节。`package.json`、缓存档案、符号链接、
硬链接与设备文件不进入 Skill bundle，来源代码不会执行。

解析顺序为递归 Preset、当前包引用、当前包声明式目录、项目 `.agents/` 与内联覆盖。
引用始终是叶子；类型冲突失败并保留来源信息。显式 Skill 引用完整覆盖同名
继承 bundle 并告警；内联字段覆盖保持原有分层语义。
验收覆盖项目与嵌套 Preset 引用的 CLI 预览、应用、检查及本地修改保护；
组合优先级不授予覆盖已修改目标的权限。
即使现有受管目标未修改，切换胜出来源也不授予隐式删除旧附件的权限；
需要删除旧附件的切换须拒绝，目标与本地运行记录保持原样。恢复原声明后可继续检查。

[冻结重建条件](../reference/cli/capability.md)

解析所选引用的来源前，先校验全部所选声明，并确认具名空间类型已在受信注册表登记。未知类型不得触发本批次的来源下载、缓存创建或加载器执行。

受信注册表在本次解析期间固定登记的类型、版本、所有者与处理函数引用。修改扩展原始声明或返回的登记对象不得改变已登记的身份或替换处理函数。处理函数内部状态不属于此保证；进程内注册表不是沙箱。
