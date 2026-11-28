# 外部 Capability 引用规范

> 状态：Partial
>
> [!WARNING]
> `source`、`type`、`ref`、`path` 按本页定义解析，每个引用只解析一个叶
> Capability。声明 `integrity`（SRI，如 `sha256-<base64>`）时会在下载与缓存
> 命中路径校验字节摘要并阻断不匹配；省略 `integrity` 仍允许解析。当前事实见
> [实现状态](../developer/implementation-status.md)。

`capabilities` 允许项目或 Preset 引用外部的单个 Capability。它是 Canonical DSL
的输入字段，不是新的架构概念，也不支持任意第三方格式转换。

```js
export default {
  capabilities: {
    review: { source: "file:./vendor/review", type: "skill" }
  }
};
```

Preset 在 `package.json#ai.capabilities` 使用相同引用形状。

| 字段 | 必需 | 含义 |
| --- | --- | --- |
| `source` | 是 | `file:`、精确 `npm:`、固定 `github:`；`url:` 为规划 |
| `type` | 是 | 单个 Canonical Capability 类型：`skill`、`agent`、`command`、`rule`、`hook` 或 `mcp` |
| `ref` | GitHub 条件必需 | commit 或不可变 tag |
| `path` | 否 | 来源内安全相对路径 |
| `integrity` | 否（远程来源推荐） | Subresource Integrity 摘要（如 `sha256-<base64>`），声明时校验归档字节 |

精确 `npm:<name>@<version>` 先查看声明该引用的 Preset（或项目）`package.json`
是否把 `<name>` 列为直接依赖。若是，则从该包目录做 Node 包解析，核验已安装
包的 `name` 与精确 `version`，再应用 `path`。未安装或没有直接依赖时，回退到
现有精确版本 `npm pack`。`npm:file:<archive.tgz>` 与 `file:` 行为不变。

嵌套 Preset 从其父 Preset 包目录解析，不依赖进程 cwd。

`type` 是 Canonical 类型判别字段，不是可执行扩展点。每个引用只解析一个
Capability；需要引用多个 Capability 时使用 Preset。发布者应先把第三方内容整理
为对应 Canonical 目录格式；Jue 不加载来源中的转换代码或脚本。

`skill` 来源以 `SKILL.md` 为主文档，并保留 `references/`、`scripts/`、
`assets/` 及其他根相对 sidecar 的路径和字节。`package.json`、缓存档案、符号链接、
硬链接与设备文件不进入 Skill bundle，来源代码不会执行。

解析顺序为递归 Preset、当前包引用、当前包声明式目录、项目 `.ai/` 与内联覆盖。
引用始终是叶子；类型冲突失败并保留来源信息。

`ai-jue.lock` 保存 schema 版本（`version: 1`）以及每个 Capability 的 `type`、
`sourceType`、`locatorHash` 与 `contentHash`（不包含原始本地路径或完整 URL）：

- **非 `--frozen` 模式**：`ai-jue.lock` 作为解析记录。可执行写入的命令（`jue apply`、
  `jue capability update`）在解析完成后写入或更新 `ai-jue.lock`，当本次解析到零个
  Capability 时清理过期的 `ai-jue.lock`；只读模式（`--dry-run`、`--check`、
  `jue inspect`）保持 `ai-jue.lock` 原样。
- **`--frozen` 模式**：强制按既有 `ai-jue.lock` 复现。解析前读取并校验
  `ai-jue.lock`，拒绝缺少 `ref` 的浮动 `github:` 引用，将每个已解析 Capability 的
  实际 `contentHash`（以及锁中记录的 `locatorHash`、`type`、`sourceType`）与
  `ai-jue.lock` 逐项比对；锁缺失、锁损坏、条目缺失或哈希不一致必须阻断。`--frozen`
  只做读取与校验，保持 `ai-jue.lock` 原样。

`capability update [id]` 强制刷新目标引用并重写 `ai-jue.lock`。路径穿越（含 `..`、
前导 `/` 或反斜杠 `\`）、符号链接、硬链接、设备文件与 FIFO 归档条目、未知 `type`、
浮动 `npm:` 版本、远端归档超时或超限、`integrity` 校验失败、凭据字面量泄漏与
`ai-jue.lock` 损坏必须阻断。

验收覆盖统一 schema、六种 `type`、嵌套资源保留、确定性 lock、`integrity` 校验、
`--frozen` 复现比对、归档与拉取安全加固、`update` 与敏感信息脱敏。
