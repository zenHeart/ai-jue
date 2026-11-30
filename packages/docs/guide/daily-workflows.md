# 日常使用手册

本页按用户任务组织 Jue 的常用流程。项目只维护一份能力来源，Jue 把它解析为
Canonical DSL，再由每个目标的 Adapter 生成对应 Artifact。

## 先建立一套共同语言

| 概念 | 用户需要记住的含义 |
| --- | --- |
| Capability | 一个可复用的原子能力，例如 skill、MCP server 或 hook |
| Preset | 按版本组合、分发多项 Capability 的 npm 包 |
| Canonical DSL | 项目配置、Preset 和 `.ai/` 共同使用的目标无关语义 |
| Agent | 能力要接入的宿主环境，例如 Claude Code、Codex 或 Hermes |
| Adapter | 把 Canonical DSL 转换为一个 Agent 原生格式的 Extension 部件 |
| Artifact | Agent 实际消费的项目配置、Plugin、Bundle 或目录 |
| Extension | 注册 Adapter、Capability mapping 和 Artifact strategy 的 npm 包 |

用户通常只维护 Capability、Preset 和项目配置。Agent 差异由 Adapter 吸收，目标
专属选项放在 `tools.<target>`，这样同一份能力可以在多个宿主之间复用。

## 从空项目开始

先安装 Core、基础 Preset 和至少一个目标 Adapter。下面以 Claude Code 为例：

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init
```

`jue init` 会询问配置文件、Preset 和 `.ai/` 目录。项目使用 ESM 时，初始化会
创建可由项目直接加载的 `ai.config.cjs`；其他项目通常使用 `ai.config.js`。初始化
不会覆盖已有配置。

配置可以从最小版本开始：

```js
module.exports = {
  presets: ["base"],
  extensions: ["ai-jue-adapter-claude"],
  targets: {
    claude: { artifact: "project" },
  },
};
```

先预览，再应用：

```bash
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude --check
npx jue apply --adapter claude
```

`--dry-run` 只展示即将产生的 Artifact 差异并保持零写入。`--check` 同样保持零写入，
同时检查配置、漂移、所有权、授权和目标确认状态，适合本地提交前和 CI。正式
`apply` 才会写入目标目录并执行 Adapter 提供的原生确认。两种只读模式都要求配置
和 Adapter 已经存在。

## 管理一组 MVP 能力资产

### 让项目目录承载目标无关能力

`.ai/` 是最小的项目能力集合。按需保留目录即可：

```text
.ai/
├── AGENTS.md                 # 项目级 context.global
├── skills/review/SKILL.md
├── commands/review/prompt.md
├── rules/style/prompt.md
├── agents/test-expert/prompt.md
├── hooks/after-edit/index.json
├── mcp.json
└── tools/<target>/config.json # 目标私有配置
```

目录中的内容会进入 Canonical DSL。`skills`、`commands`、`rules`、`agents`、
`hooks` 和 `mcp.servers` 是可组合的原子 Capability 类型；文件名或目录名是能力
ID。能力正文保持在来源目录，目标文件由 `apply` 生成。

### 组合 Preset 与外部 Capability

团队共享资产放在 Preset，项目局部资产放在 `.ai/`，单个外部叶子能力用
`capabilities` 引用：

```js
module.exports = {
  presets: ["base", "team"],
  capabilities: {
    review: {
      source: "file:./vendor/review-skill",
      type: "skill",
    },
  },
};
```

`file:`、精确版本的 `npm:` 和固定 ref 的 `github:` 都由 Capability Source 规范
定义。首次正式应用会解析来源并更新 `ai-jue.lock`，随后可使用 `--frozen` 要求
锁定身份保持不变。需要复用多项能力时创建或引用 Preset，避免在每个项目重复粘贴
同一份正文。

项目配置只保留少量局部覆盖。公共语义放在 Canonical 字段，目标专属选项放在
`tools.<target>`。例如 Hermes 的定时任务属于 Hermes 私有能力：

```js
module.exports = {
  tools: {
    hermes: {
      cron: {
        "daily-review": {
          name: "daily-review",
          prompt: "echo review",
          schedule: "0 9 * * *",
          enabled: true,
        },
      },
    },
  },
};
```

该字段由 Hermes workspace Adapter 写入 `cron/jobs.json`，不进入通用 Canonical
结果。其他目标不会读取它，具体边界见 [Hermes 支持画像](../agents/hermes.md)。

## 同一能力接入多个 Agent

为每个目标安装对应 Extension，并在配置中声明目标与 Artifact：

```bash
npm install -D ai-jue-adapter-codex ai-jue-adapter-openclaw ai-jue-adapter-hermes
```

```js
module.exports = {
  presets: ["base"],
  extensions: [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
    "ai-jue-adapter-openclaw",
    "ai-jue-adapter-hermes",
  ],
  targets: {
    claude: { artifact: "project" },
    codex: { artifact: "project" },
    openclaw: { artifact: "workspace" },
    hermes: { artifact: "workspace" },
  },
};
```

先一次预览全部目标：

```bash
npx jue apply --all --dry-run
npx jue apply --all --check
npx jue apply --all
```

`targets.<target>.artifact` 使用 Adapter metadata 声明的 Artifact ID。`auto` 会选
Adapter 的稳定缺省值；需要 Plugin、Bundle 或其他非缺省形态时显式写出 Artifact。
一个 Extension 可以提供多个 Adapter，命令行可使用 `package#adapterId` 选择其中
一个。

OpenClaw 的 `compatible-bundle` 由 `tools.openclaw.bundleAdapter` 指定生成它的
Extension；这份选择属于目标私有配置，聚合 Artifact 仍通过 Core 的统一差异执行。

## 在另一台设备上恢复

跨设备同步的是来源和锁定信息。将以下文件纳入项目版本控制：

- `ai.config.js` 或 `ai.config.cjs`；
- `package.json` 与 npm/pnpm/yarn lockfile；
- `.ai/`、项目自有 Preset 源码和 `ai-jue.lock`；
- 需要发布的 Preset 或 Extension 的版本引用。

在新设备上按同一包管理器安装依赖，然后先预览和检查：

```bash
npm install
npx jue apply --all --dry-run
npx jue apply --all --check --frozen
npx jue apply --all
```

`apply` 会在新设备的项目或用户 Artifact 根生成目标文件。宿主的运行时状态、
缓存、会话和凭据由 Agent 自己管理，不放入能力来源；MCP 的密钥使用运行时环境
注入。这样换设备时只需恢复项目来源和依赖，生成结果由同一条转换链重建。

## 从已有原生配置迁移

### 先生成迁移计划

`jue format` 默认只扫描并打印迁移计划，不修改文件：

```bash
npx jue format
```

当前自动扫描的项目表面包括 Claude Code、Cursor、Trae 和 OpenCode。计划会列出
来源文件、目标 `.ai/` 路径、冲突和需要人工复核的项目。

### 写入并重新应用

确认来源和目标后执行：

```bash
npx jue format --write
npx jue inspect --diagnostics
npx jue apply --adapter claude --dry-run
```

`--write` 遇到目标冲突时会保留原文件并停止该项。只有在已保存原始配置、明确
接受覆盖结果时才使用 `--force`。迁移后的 `.ai/` 是新的 Canonical 来源，原生
目标文件由 Adapter 重新生成。

## 诊断与常见修复

先使用只读命令收集事实：

```bash
npx jue inspect --diagnostics
npx jue inspect --extension ai-jue-adapter-claude --diagnostics
```

| 现象 | 处理路径 |
| --- | --- |
| dry-run 或 check 提示没有配置 | 先执行 `jue init`，或在项目根创建 `ai.config.js` / `ai.config.cjs` |
| 提示 Adapter 未安装 | 在项目中安装对应 `ai-jue-adapter-*` 包，再重复只读命令 |
| 没有选中目标 | 使用 `--adapter <alias>`，或在 `extensions` 与 `targets` 中声明目标 |
| check 报告漂移或冲突 | 读取报告的路径与 ownership，检查目标文件后再决定保留人工修改还是重新 apply |
| 外部 Capability 无法解析 | 检查 `source`、直接依赖和 `ai-jue.lock`；首次解析需运行正式 `apply`，然后再使用 `--frozen` |
| 目标私有字段校验失败 | 查看对应 Agent 支持画像，确认字段位于 `tools.<target>` 且 Artifact 与 Adapter 支持范围一致 |
| 结果显示 `unconfirmed` | 检查目标 Agent 的原生确认命令是否存在，再根据确认状态决定是否接受结果 |

诊断输出中的 Adapter、Artifact、scope、Artifact root 和 change 状态构成一次可
复核证据。把它与正式 apply 的输出一起保留，便于在 CI 或另一台设备重现问题。

## 一次完整的日常循环

```text
编辑 Preset / .ai / ai.config
          ↓
jue apply --dry-run      查看 Canonical → Artifact 差异
          ↓
jue apply --check        检查漂移、所有权和确认状态
          ↓
jue apply                原子写入目标 Artifact
          ↓
jue inspect --diagnostics 读取目标表面并定位异常
```

完成一次修改的判断依据是来源已提交、预览差异经过复核、check 退出码为 0，且
目标 Agent 的实际读取或原生确认路径能够看到预期能力。
