# Preset npm 包约定

Preset 是声明式 Capability 包。包名建议 `jue-preset-<id>`，manifest 位于
`package.json#ai`。

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "files": ["AGENTS.md", "skills", "capabilities"],
  "dependencies": { "jue-preset-base": "^3.2.3" },
  "ai": {
    "presets": ["base"],
    "capabilities": {
      "review": {
        "source": "file:./capabilities/review",
        "type": "skill"
      }
    }
  }
}
```

## `package.json#ai`

| 字段 | 必需 | 类型 | 含义 |
| --- | --- | --- | --- |
| `presets` | 否 | `string[]` | 递归依赖，依赖优先、当前覆盖 |
| `capabilities` | 否 | `Record<string, CapabilityRef>` | 外部叶子引用 |

至少存在一项本地 Capability、`presets` 或 `capabilities`。

团队预设依赖另一份预设时，在 `dependencies` 里安装对应的 npm 包，在 `ai.presets` 里列出要组合的名称。即使只依赖一个，也写成 `["base"]`。每个名称去掉首尾空白后必须有内容。只有本地资产时可以省略 `ai` 或使用 `"presets": []`。

若预览报告 `jue-preset-team/package.json#ai.presets`，请在该预设的源包里修正列表，更新项目依赖，再用 `npx jue apply --adapter codex --dry-run` 核对团队指令和附件。此前若有遗漏，先对照原件再应用。

## `CapabilityRef`

| 字段 | 必需 | 类型 |
| --- | --- | --- |
| `source` | 是 | `file:` / `npm:` / `github:` |
| `type` | 是 | `skill` / `agent` / `command` / `rule` / `hook` / `mcp` 或受信 Extension 注册的类型，如 `team/badge` |
| `ref` | 条件 | Git ref |
| `path` | 否 | 来源内相对路径 |
| `integrity` | 否 | Subresource Integrity 哈希 |

上例的 `capabilities/review/` 与 `package.json` 一起打包，路径相对于声明它的预设。按[冻结重建](./cli/capability.md)检查团队交付。若使用 `team/badge` 这样的自定义类型，在项目中声明[提供该类型的 Extension](./extension-api.md)，再选择能够处理它的 Adapter。

整包用 `presets` 引用已安装的 npm 包名或简写。单项能力的 `github:` 默认从公开仓库下载归档。当前进程提供 `githubToken`、`GITHUB_TOKEN` 或 `GH_TOKEN` 时，Jue 通过 GitHub API 读取同一 revision 的私有归档；未提供令牌时也会尝试复用当前主机的 `gh auth login` 状态。令牌只在本次请求的内存中使用，不写入预设、缓存或日志。遇到 404 时核对仓库、提交和授权状态。私有内容也可用[已安装的团队包](../guide/local-preset-development.md#private-preset)，按精确版本引用其中一项，或用 `file:` 引用已获授权的本地目录。

引用是单个 Capability 叶子，不递归展开 Preset，也不返回 Capability 集合。

## Capability 清单

| 路径 | Canonical |
| --- | --- |
| `AGENTS.md` | `context.global` |
| `skills/<id>/SKILL.md` | `skills.<id>` |
| `commands/<id>.md` 或 `commands/<id>/prompt.md` | `commands.<id>` |
| `rules/<id>.md` 或 `rules/<id>/prompt.md` | `rules.<id>` |
| `agents/<id>.md` 或 `agents/<id>/prompt.md` | `agents.<id>` |
| `hooks/<id>.md`、`hooks/<id>/prompt.md` 或 `hooks/<id>/index.json` | `hooks.<id>` |
| `mcp.json` | `mcp` |
| `tools/<target>/config.json` | 当前目标的非 Canonical 配置 |

简单 Capability 使用单个 Markdown 文件；需要目录结构时使用同名目录。
同一类型内的一个 `<id>` 只能选择一种模式。Markdown frontmatter 写入 Canonical
元数据，正文写入 Capability 内容；hook 正文写入 `script`。例如 `demo.md` 与 `demo-compact.md` 分别定义 `demo` 和 `demo-compact`。

收录规则、命令和子 Agent 时，来源适配器读出的 `files`、`references`、`scripts`、`assets` 字段保存在 Markdown 顶部的元数据中。在技能中，这些字段描述[附件文件](../specs/canonical-model.md)。在客户端使用前，核对目标适配器对这些字段的映射。

Preset 不包含 Extension 入口、安装状态、凭据、用户配置或目标 Plugin 运行时代码。
`package.json` 是 Preset 的包与配置入口。为保持数据与可执行代码的信任边界，
Preset 与 Extension 分别发布。
