# 规范：共享能力结构

> 状态：Accepted
> 版本：1.0.0

## 1. 目标

本文档定义以下环节共同使用的唯一内部结构：

- 用户配置（`ai.config.js`、Preset、`.ai/`）
- 核心解析（`load -> merge -> validate -> normalize`）
- Adapter（优先为 `claude-code`、`codex`、`openclaw`、`hermes`）

Adapter 必须消费规范化后的共享结构，不得猜测私有输入形状。

注意：

- 本规范描述目标共享内部结构。
- 当前实现仍有差异时，本规范保持目标合同，差异记录到
  [实现状态](../developer/implementation-status.md)，不得用实现反向改写语义。

## 2. 支持的 Capability 集合

### 2.1 原子 Capability（6 类）

- `rules`
- `commands`
- `skills`
- `agents`
- `hooks`
- `mcp.servers`

以上六类是仅有的原子 Capability 类型。新增原子能力类别必须经过
[架构](../architecture/)定义的晋升规则。

### 2.2 文档级上下文

- `context.global`——采用分层追加方式合并的全局上下文，不是原子
  Capability（见 §4.3）。
`CanonicalDocument` 由文档级 `context` 和六类原子 Capability 组成。
`context.global` 不可独立寻址，但必须参与 provenance、合并、转换和往返验证。

`tools.<target>` 属于项目或 Preset 的目标配置，不属于 Canonical DSL。Core 在
normalize 前将它从 Canonical 输入中分离，并只传给当前目标 Adapter。

## 3. Canonical 结构

### 3.1 全局上下文

```ts
context?: {
  global?: string
}
```

`context.global` 是按分层追加语义合并的文本内容。

### 3.2 Rules

```ts
rules?: Record<string, {
  content?: string
  prompt?: string
  description?: string
  globs?: string | string[]
  alwaysApply?: boolean
}>
```

规范化规则：

- 可以接受 `prompt` 作为兼容输入。
- 规范化后的 Adapter 应消费 `content` 作为标准规则正文。

### 3.3 Commands

```ts
commands?: Record<string, {
  prompt?: string
  content?: string
  description?: string
  triggers?: string[]
  disableModelInvocation?: boolean
  userInvocable?: boolean
}>
```

目标规范化规则：

- 保留 `content -> prompt` 兼容性。
- 规范化过程镜像 `content` 与 `prompt`。
- 没有非空可执行正文的 command 必须通过 Canonical 校验失败。

### 3.4 Skills

```ts
skills?: Record<string, {
  name?: string
  prompt?: string
  content?: string
  description?: string
  allowedTools?: string[]
  "allowed-tools"?: string[]
  disableModelInvocation?: boolean
  userInvocable?: boolean
  references?: Record<string, string>
  scripts?: Record<string, string>
  assets?: Record<string, string>
  files?: Record<string, string> // Skill 根目录相对 sidecar
}>
```

`files` 保留 `SKILL.md` 同级及其他自定义子目录中的安全相对路径；标准
`references`、`scripts`、`assets` 仍使用各自命名空间。二进制值使用
`{ content, encoding: "base64" }`。

规范化规则：

- 镜像 `prompt` 与 `content`，使 Adapter 可以消费任一字段且不会静默丢失。

### 3.5 Agents

```ts
agents?: Record<string, {
  name?: string
  prompt?: string
  content?: string
  description?: string
  skills?: string[]
}>
```

规范化规则：

- 镜像 `prompt` 与 `content`。

### 3.6 Hooks

```ts
hooks?: Record<string,
  string |
  {
    script: string
    commandWindows?: string
    matcher?: string
    tools?: string[]
    type?: string
    async?: boolean
    timeout?: number
  } |
  Array<{
    script: string
    commandWindows?: string
    matcher?: string
    tools?: string[]
    type?: string
    async?: boolean
    timeout?: number
  }>
>
```

目标规范化规则：

- 必须保留结构化 hook 对象。
- Adapter 可以降级不受支持的 hook 元数据，但 core 不得过早将其扁平化。
- 数组表示同一事件存在多个 Canonical hook 定义。
- 工具原生 hook 数组不是 Canonical 输入，应放在 `tools.<tool>` 下。

### 3.7 MCP

```ts
mcp?: {
  servers?: Record<string, {
    command: string
    args?: string[]
    env?: Record<string, string>
    disabled?: boolean
    autoApprove?: string[]
    scope?: "local" | "project" | "user"
  }>
}
```

## 4. 合并规则

### 4.1 结构化 Capability

`rules / commands / skills / agents / hooks / mcp` 使用深度对象合并。

同一键的后置层覆盖前置层。

### 4.2 Preset 与 `.ai` 目录映射

- 根目录 `AGENTS.md` -> `context.global`
- `rules/<name>/prompt.md` -> `rules.<name>`
- `commands/<name>/prompt.md` -> `commands.<name>`
- `skills/<name>/SKILL.md` -> `skills.<name>`
- `agents/<name>/prompt.md` -> `agents.<name>`
- `hooks/<name>/index.json` -> `hooks.<name>`
- 根目录 `mcp.json` -> `mcp`
- `tools/<tool>/config.json` -> 当前目标的非 Canonical 配置

根目录 `mcp.json` 的结构与 Canonical `mcp` 对象一致：
`{"servers": {...}}`。

### 4.3 全局上下文

`context.global` 按以下顺序追加合并：

1. 嵌套 Preset 依赖链
2. 当前 Preset
3. `.ai/AGENTS.md`
4. 根目录 `AGENTS.md`
5. `ai.config.js context.global`

这是追加语义，而不是替换语义。

## 5. Adapter 映射边界

### 5.1 Claude

声明能力（`packages/ai-jue-adapter-claude/src/index.ts`）：`rules`、`commands`、`skills`、`agents`、`hooks`、`mcp` 均为 `supported`；`supportedScopes: ["project", "user"]`。

#### 5.1.1 Project（含 user scope）

- `context.global` -> 根目录 `CLAUDE.md`（project scope，托管块直写）或 `~/.claude/CLAUDE.md`（user scope）；读取时解析 `@<path>` 引用（最多 5 层）
- `rules` -> `.claude/rules/*.md`（`globs` 映射为 `paths` frontmatter）
- `commands` -> `.claude/commands/*.md`
- `skills` -> `.claude/skills/*/SKILL.md`（含 `references/`、`scripts/`、`assets/`、`files`）
- `agents` -> `.claude/agents/*.md`
- `hooks` -> `.claude/settings.json`（`hooks` 字段）
- `mcp.servers` -> `.mcp.json`（project scope）或 `~/.claude.json` 的 `mcpServers` 字段（user scope）
- target-specific settings -> `tools.claude` 合并写入 `.claude/settings.json`

#### 5.1.2 Plugin（仅 project scope）

- manifest -> `.claude-plugin/plugin.json`
- `rules` -> `rules/*.md`
- `commands` -> `commands/*.md`
- `skills` -> `skills/*/SKILL.md`
- `agents` -> `agents/*.md`
- `hooks` -> `hooks/hooks.json`（`{ hooks }`）
- `mcp.servers` -> 根目录 `.mcp.json`

Plugin 不含 `context.global` 与 project-only `tools.claude` 设置面。

### 5.2 Cursor

声明能力（`packages/ai-jue-adapter-cursor/src/index.ts`）：`rules`、`commands`、`skills`、`agents`、`hooks`、`mcp` 均为 `supported`；`supportedScopes: ["project", "user"]`。

#### 5.2.1 Project

- `context.global` -> 根目录 `AGENTS.md`
- `rules` -> `.cursor/rules/*.mdc`
- `commands` -> `.cursor/commands/*.md`
- `skills` -> `.cursor/skills/*/SKILL.md`
- `agents` -> `.cursor/agents/*.md`
- `hooks` -> `.cursor/hooks.json`（`{ version: 1, hooks }`）
- `mcp.servers` -> `.cursor/mcp.json`
- target-specific settings -> `tools.cursor` → `.cursor/settings.json`、ignore 文件

#### 5.2.2 Plugin

- manifest -> `.cursor-plugin/plugin.json`（`name` 必需；`variables` 为 target-private 透传）
- `rules` -> `rules/*.mdc`
- `commands` -> `commands/*.md`
- `skills` -> `skills/*/SKILL.md`
- `agents` -> `agents/*.md`
- `hooks` -> `hooks/hooks.json`（`{ hooks }`，无 `version`）
- `mcp.servers` -> 根目录 `mcp.json`

Plugin 不含 `context.global` 与 `tools.cursor` project 设置面。

### 5.3 Codex

声明能力（`packages/ai-jue-adapter-codex/src/index.ts`）：`skills`、`agents`、`hooks` 为 `supported`；`rules`、`commands`、`mcp` 为 `degraded`；`supportedScopes: ["project", "user"]`。用户 scope 只写入目标支持的 context、skills 与 MCP 子集。

#### 5.3.1 Project

- `context.global` -> 根目录 `AGENTS.md`（托管块）
- `rules` -> `degraded`（无独立 rules 目录，规则正文通过 `context.global` 汇入 `AGENTS.md`）
- `commands` -> `degraded`（无独立持久命令文件，read/write 为 no-op）
- `skills` -> `.agents/skills/*/SKILL.md`（含 `references/`、`scripts/`、`assets/`、`files`）
- `agents` -> `.codex/agents/*.toml`
- `hooks` -> `.codex/hooks.json`（`hooks` 字段，支持 `commandWindows`）
- `mcp.servers` -> `degraded`（读取 `.codex/config.toml` 的 `[mcp_servers.*]` 表并校验凭据，project 形态写入为 no-op）

#### 5.3.2 Plugin

- manifest -> `.codex-plugin/plugin.json`
- `skills` -> `skills/*/SKILL.md`
- `mcp.servers` -> 根目录 `.mcp.json`（仅支持 `project` scope）
- `agents`、`hooks` 沿用对应映射；Plugin 不含 `context.global`。

### 5.4 OpenClaw

声明能力（`packages/ai-jue-adapter-openclaw/src/index.ts`）：`skills`、`hooks` 为 `supported`；`rules`、`commands`、`agents`、`mcp` 为 `degraded`；`supportedScopes: ["project", "user"]`。用户 scope 映射到默认 workspace。

#### 5.4.1 Workspace

- `context.global` -> 根目录 `AGENTS.md`（托管块）
- `skills` -> `skills/*/SKILL.md`（含 `references/`、`scripts/`、`assets/`、`files`）
- `hooks` -> `hooks/<name>/HOOK.md` + `handler.js`（shell 命令 hook 包装为合法 CommonJS handler）
- `rules` / `commands` / `agents` -> `degraded`（无 per-workspace 对应目录，read/write 为 no-op）
- `mcp.servers` -> `degraded`（只读解析 `openclaw.json` 中的 `mcp.servers` 并校验凭据，不回写全局配置）

#### 5.4.2 Compatible Bundle

- 按 `tools.openclaw.bundleFormat`（`auto` | `claude` | `codex` | `cursor`；`auto` 仅在 Claude 与 Codex 间选择，含 hooks 时选 Codex）委托目标 Plugin 布局写出可安装 Bundle；委托 Codex 且存在 hooks 时保留 OpenClaw 原生 `hooks/<name>/HOOK.md` + `handler.js`。

### 5.5 Hermes

声明能力（`packages/ai-jue-adapter-hermes/src/index.ts`）：`skills`、`mcp` 为 `supported`；`commands`、`agents` 为 `degraded`；`rules`、`hooks` 为 `unsupported`；`supportedScopes: ["project", "user"]`。用户 scope 映射到 `~/.hermes/` 的 context、skills、MCP 与 cron 子集。

#### 5.5.1 Workspace

- `context.global` -> 根目录 `MEMORY.md`（托管块）
- `skills` -> `skills/<category>/<name>/SKILL.md`（含 `references/`、`scripts/`、`assets/`；扁平 key 回退到 `general` 分类并在读取时对称还原）
- `mcp.servers` -> `config.yaml` 的 `mcp.servers` 键（YAML 深度合并，保留未托管字段）
- `commands` / `agents` -> `degraded`（per-workspace 映射为 no-op）
- `rules` / `hooks` -> `unsupported`
- target-specific settings -> `tools.hermes.cron` 经 `WriteContext.toolsConfig` / `ReadContext.tools` 透传至 `cron/jobs.json`

#### 5.5.2 Skill Plugin

- manifest 与入口 -> `plugin.yaml` + 托管 `__init__.py`（仅注册 skills）
- `skills` -> 扁平 `skills/<name>/SKILL.md`

### 5.6 Antigravity / Agy

声明能力（`packages/ai-jue-adapter-antigravity/src/index.ts`）：`rules`、`skills`、`agents`、`hooks`、`mcp` 为 `supported`；`commands` 为 `degraded`；`supportedScopes: ["project", "user"]`。

#### 5.6.1 Project / User

- `context.global` -> `AGENTS.md`（project 根目录或 `~/.gemini/config/`）
- `rules` -> `.agents/rules/*.md`（user scope 为 `rules/*.md`）
- `commands` -> `skills/<name>/SKILL.md` 投影
- `skills` -> `.agents/skills/<name>/SKILL.md`（user scope 为 `skills/<name>/SKILL.md`）
- `agents` -> `.agents/agents/<name>.md`
- `hooks` -> `.agents/hooks.json`
- `mcp.servers` -> `.agents/mcp_config.json` 的 `mcpServers`

#### 5.6.2 Plugin

- manifest -> `plugin.json`
- `rules`、`skills`、`agents`、`hooks`、`mcp` -> Plugin 根目录对应组件
- Plugin 不含 `context.global`；manifest 通过 `tools.antigravity.pluginManifest` 提供

## 6. 校验策略

- 无效的共享结构必须在 core 校验中失败。
- Adapter 不得静默发明不受支持的顶层 Capability。
- 目标工具不支持的能力必须明确降级，不得静默忽略。
