# 项目配置 Reference

> [!NOTE]
> `targets.<adapter>` 的 `artifact`、`enabled` 与 `scope` 参与 apply 选择流程。
> `scope` 只包含 `project | user`；CLI `--scope` 优先于 target 配置，默认
> `project`。Adapter 必须显式声明支持 `user` 才能获得用户目录写入权限。

推荐的项目配置文件是根目录 `ai.config.js`（同时也通过 `cosmiconfig` 支持多种常见配置文件名，见下方「配置发现与错误」）。它选择 Preset、Extension 和 Target，并
提供项目最高优先级覆盖；Preset 包的 `package.json#ai` 是另一种容器，见
[Preset Manifest](preset-manifest.md)。

```js
export default {
  presets: ["base", "team"],
  capabilities: {},
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
    "ai-jue-adapter-openclaw"
  ],
  targets: {
    claude: { artifact: "project", scope: "user" },
    codex: { artifact: "auto", scope: "project" }
  },
  context: { global: "Project-specific constraints." },
  skills: {},
  agents: {},
  commands: {},
  rules: {},
  hooks: {},
  mcp: { servers: {} },
  tools: { codex: {}, openclaw: {} },
  language: "zh"
};
```

## 顶层字段

| 字段 | 类型 | 默认值 | 含义 |
| --- | --- | --- | --- |
| `presets` | `string[]` | `[]` | 有序 Preset 引用 |
| `capabilities` | `Record<string, CapabilityRef>` | `{}` | 外部 Capability 叶子 |
| `extensions` | `string[]` | 未声明（自动发现） | 显式信任的 Extension 白名单；声明后仅加载列出的包 |
| `targets` | `Record<string, TargetSelection>` | `{}` | 目标与 Artifact 选择 |
| `context.global` | `string` | `""` | 项目最高优先级上下文 |
| `skills` | `Record<string, Skill>` | `{}` | 内联 skill 覆盖 |
| `agents` | `Record<string, Agent>` | `{}` | 内联 agent 覆盖 |
| `commands` | `Record<string, Command>` | `{}` | 内联 command 覆盖 |
| `rules` | `Record<string, Rule>` | `{}` | 内联 rule 覆盖 |
| `hooks` | `Record<string, Hook>` | `{}` | 内联 hook 覆盖 |
| `mcp.servers` | `Record<string, McpServer>` | `{}` | MCP server |
| `tools` | `Record<string, unknown>` | `{}` | target-specific settings |
| `language` | `"zh" \| "en"` | `"en"` | 生成内容语言 |

未知字段失败。

`McpServer` 使用 `command` 表示本地 server，或使用 `url` 表示远程 server。
`args`、`env`、`headers`、`type`、`disabled`、`autoApprove` 与 `scope` 会保留在
Canonical DSL 中。凭据必须使用运行时环境引用，不得写入字面量。

Hermes 的定时任务使用 `tools.hermes.cron` 配置。Hermes workspace Adapter 将其完整
写入 `cron/jobs.json`，作为目标私有配置参与写入流程。

## `TargetSelection`

| 字段 | 类型 | 默认值 | 规则 |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `true` | `false` 时跳过自动发现与 `--all`；显式 `--adapter` 仍按用户选择执行 |
| `artifact` | `string \| "auto"` | `"auto"` | 必须由 Adapter 声明 |
| `scope` | `"project" \| "user"` | `"project"` | 选择项目或用户 Artifact 根；Adapter 不支持时在写入前失败 |

`auto` 选择 Adapter 的稳定默认 Artifact。非默认 Artifact 通过 `artifact` 或
`--artifact` 显式选择；该选择进入 Artifact 转换环境，不进入 Canonical DSL。

配置发现根与 Artifact 根彼此独立。`scope: "user"` 仍从当前项目加载 Preset、
Capability 和 lock，但 Core 将获授权 Artifact 根解析为用户家目录。Plugin、
compatible-bundle 与 skill-plugin 不能和 user scope 组合。

## Extension 加载

<<<<<<< HEAD
安装依赖不等于信任。配置中声明 `extensions` 即启用信任白名单（支持包名或内置短别名）：
只有 `extensions` 显式列出的 Extension/Adapter 包才允许加载可执行入口，未列出的已安装包会在
发现阶段跳过并给出可见告警，显式通过 `--adapter` 请求未列入白名单的包时退出 `1`。
未声明 `extensions` 时，保持对已安装 Adapter 的自动发现。Extension 请求的实际副作用由
`apply` 在执行前逐项展示和授权。
=======
安装依赖不等于信任。自动发现只加载 `extensions` 显式列出的包，或在没有
Extension 列表时加载启用的 `targets` 对应包。显式 `--adapter` 是一次明确的用户
选择。Extension 请求的实际副作用由 `apply` 在执行前逐项展示和授权。
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

## 合并顺序

低到高（与 `packages/ai-jue/src/resolver.ts` 实际解析顺序一致）：

1. `presets` 按数组顺序递归展开；
2. 项目本地资产目录 `.ai/`（若 `.ai/` 不存在则兼容回退 `.jue/`）；
3. 根 `AGENTS.md`（去除托管块后的用户内容，合并进 `context.global`）；
4. `extends` 声明的本地扩展文件；
5. 项目 `capabilities` 外部引用；
6. 项目配置文件中的内联 Canonical 字段；
7. 将 `tools.<target>` 作为当前目标的独立 Adapter 配置。

`context.global` 分层追加；结构化能力按 ID 深合并；类型冲突失败；每次覆盖记录
provenance。Target、Extension、Artifact 选择和 `tools.<target>` 不进入
Canonical DSL。

## 配置发现与错误

Core 通过 `cosmiconfig("ai")` 从当前工作目录起按以下优先级搜索项目配置：

`ai.config.{js,cjs,json}` → `.airc.{js,cjs,json}` → `jue.config.{js,cjs,json}` →
`.juerc.{js,cjs,json}` → `package.json#ai`。

配置校验失败、未知字段、重复 ID、无效 Target、Extension API 不兼容均退出 `1`，
且不得部分执行 `apply`。
