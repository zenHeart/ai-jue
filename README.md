# ai-jue

<div align="center">

**一次沉淀，跨 Agent、跨设备一键复用你的 AI 资产**

[![NPM version](https://img.shields.io/npm/v/ai-jue.svg?style=flat)](https://www.npmjs.com/package/ai-jue)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml/badge.svg)](https://github.com/zenHeart/ai-jue/actions/workflows/ci.yml)

[English](README.en.md) | **简体中文**

把现有 Agent 的规则、技能和 MCP 配置沉淀为一份资产，适配到 Claude Code、Codex、
Grok Build、OpenClaw、Hermes 或 Antigravity / Agy，并跨项目、跨设备复用。

[**📖 为什么叫 ai-jue (AI 诀)？**](#为什么叫-ai-jue-ai-诀)

**从现有项目资产开始：**

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

其他真实场景：

```bash
# 提升 Claude Code 到用户空间，跨项目复用
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user

# 从个人资产库恢复，并锁定来源
npx jue apply --config /path/to/asset-repo --all --check --frozen
```

只想先完成一个开发任务？[复制一段 Prompt](packages/docs/guide/start-with-a-prompt.md)，
无需安装。

</div>

---

<!-- TABLE OF CONTENTS -->
<details>
<summary>📖 目录</summary>

- [ai-jue](#ai-jue)
  - [为什么叫 ai-jue (AI 诀)？](#为什么叫-ai-jue-ai-诀)
  - [为什么需要 ai-jue？](#为什么需要-ai-jue)
  - [快速开始](#快速开始)
    - [适配现有资产](#适配现有资产)
    - [提升到用户空间](#提升到用户空间)
    - [跨设备恢复](#跨设备恢复)
    - [零安装 Prompt 体验](#零安装-prompt-体验)
  - [典型场景](#典型场景)
  - [核心功能](#核心功能)
    - [🧭 最小知识原则（能力目录约定）](#-最小知识原则能力目录约定)
    - [🎯 多预设组合](#-多预设组合)
    - [📁 本地资产扩展](#-本地资产扩展)
    - [🔌 MCP Server 统一分发](#-mcp-server-统一分发)
    - [👀 Watch 模式](#-watch-模式)
    - [🛡️ 智能共存](#️-智能共存)
  - [官方预设](#官方预设)
  - [工作原理](#工作原理)
  - [CLI 命令](#cli-命令)
  - [创建自己的预设](#创建自己的预设)
  - [发布流程](#发布流程)
  - [路线图](#路线图)
  - [贡献](#贡献)
  - [License](#license)

</details>

---

## 为什么叫 ai-jue (AI 诀)？

**“诀” (jué)**，在中文语境里代表着高浓度的知识沉淀与极其高效的操作指引：

- **口诀 (Mnemonic)**：将复杂的工程指令化繁为简，易于记忆与传播。
- **秘诀 (Secret Recipe)**：代表着一流开发者在特定领域（如 React、Rust）沉淀下来的独到 AI 互动策略。
- **诀窍 (Knack)**：是那些能让 AI 表现从“平庸”跨越到“卓越”的关键资产。

项目命名为 **ai-jue**，寓意着它不仅是一个配置转换工具，更是一个**“AI 经验过滤器”**。它将开发者脑海中零散的、碎片化的灵感，提炼为一套套结构化的“AI 秘诀（Presets）”，让这些高质量的协作策略得以在不同项目间无损流转。

---

## 为什么需要 ai-jue？

`ai-jue` 项目的诞生，是为了解决 AI 辅助开发时代下，开发者经验无法有效沉淀、复用和共享的核心痛点。

1. **配置碎片化 (Configuration Fragmentation)**
    - **问题**: 每个 AI 编辑器都有自己独立的配置文件（`.codex/`, `CLAUDE.md`, `.cursor/rules/` 等）。跨项目、跨工具维护这些零散的配置，繁琐且容易不同步。
    - **解法**: 提供一个统一的入口 `ai.config.js`，一次配置，自动生成各编辑器的配置文件。

2. **经验碎片化 (Experience Fragmentation)**
    - **问题**: 开发者在使用 AI 的过程中积累的高价值经验（优质 Prompt、Skills、上下文指令），大多散落在个人笔记中，无法结构化沉淀，更难以在团队间高效共享和同步。
    - **解法**: 通过 `.ai` 目录实现配置的**自循环**——开发者在项目中积累的 Commands、Skills 等资产天然以结构化形式沉淀在 `.ai/` 目录中，成熟后通过 Preset 工具链打包为 npm 预设。

**总结：`ai-jue` 的使命是将开发者高价值的"AI 开发能力"进行标准化、工程化和资产化，成为 AI 开发领域的 ESLint。**

---

## 快速开始

### 适配现有资产

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

`jue init --from` 创建最小 `ai.config.js` 和 `.ai/`。`--dry-run` 与 `--check`
都是只读操作；正式 `apply` 原子写入目标 Artifact，并调用原生确认路径。

### 提升到用户空间

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

配置仍从当前项目或 `--config` 指定的资产仓库解析，Artifact 写入目标 Agent 的
用户原生路径。六个内置 Adapter 均声明了 user scope，但每个目标只写入自己的能力
子集。首次使用请按[六个 Agent 快速路径](packages/docs/guide/agent-quickstarts.md)
逐个目标预览和验证，不要把 `--all --scope user` 当作通用成功路径。

### 跨设备恢复

Claude Code 和 Codex 用户技能只需[绑定私有仓并审阅首次提交](packages/docs/guide/cross-device-sync.md)，即可从任意项目运行 `jue apply --sync` 更新。用 `jue apply --sync --automatic on` 开启后台接收。

要从已有克隆恢复完整配置，请在资产仓目录执行以下命令。

```bash
cd /path/to/asset-repo
npm ci
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --dry-run --frozen
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --frozen
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --check --frozen
```

同步 `ai.config.js`、`.ai/`、Preset 来源、`package.json`、包 lock 和存在时的
`ai-jue.lock`。不要同步凭据、会话、缓存或 `node_modules/`。

### 零安装 Prompt 体验

打开项目目录，使用能读取项目文件的编程 Agent，复制下面内容，把方括号换成你的任务：

```text
你是我的工程协作助手。先阅读当前项目，复述我的目标，然后给出最小计划、影响范围和验证方式。确认方向后小步实现，保持现有行为兼容，最后只报告实际执行过的检查。

我的任务是：[描述任务]
```

更多场景见[提示词上手](packages/docs/guide/start-with-a-prompt.md)。

### 生成可分发 Plugin

```bash
npx jue apply --adapter cursor --artifact plugin
npx jue apply --adapter claude-code --artifact plugin
npx jue apply --adapter codex --artifact plugin
```

Grok Build 2.x 使用 `cursor` Adapter 的项目技能目录，见[项目技能验证步骤](https://jue.zenheart.site/guide/agent-quickstarts.html#four-skills)。

Cursor Plugin 输出 `.cursor-plugin/plugin.json` 与根级 `rules/`、`skills/` 等；本地加载见
[`packages/ai-jue-adapter-cursor/fixtures/README.md`](packages/ai-jue-adapter-cursor/fixtures/README.md)。

## 典型场景

| 场景 | 复制这句 Prompt | 你会先得到 |
| --- | --- | --- |
| 实现功能 | “增加 [功能]，先给影响范围和验证方案，等我确认后再实现。” | 最小计划、文件清单、验证命令 |
| 修复缺陷 | “按 [步骤] 复现，定位根因，做最小修复并补回归测试。” | 复现证据、根因、修复范围 |
| 代码审查 | “按严重程度审查当前改动，每个问题给出文件、行号和证据。” | 优先级明确的问题清单 |
| 理解项目 | “按用户请求到数据流解释主流程，标出关键入口和风险点。” | 可追踪的主流程与关键文件 |

完整示例见[提示词上手](packages/docs/guide/start-with-a-prompt.md)。

---

## 核心功能

### 🧭 最小知识原则（能力目录约定）

`ai-jue` 的核心设计原则是：尽量复用主流 AI 工具已有习惯，不引入额外心智负担。能力目录采用如下约定：

- 项目根目录 `AGENTS.md`：存在即自动注入全局上下文（零额外配置）
- `skills/`：技能资产（主流规范）
- `AGENTS.md`：系统上下文与强约束（主流规范）
- `commands/`：自定义命令（主流实践）
- `rules/`：项目规则（主流实践）
- `agents/`：自定义代理（规范名称）
- `hooks/`：生命周期钩子（主流实践）
- `tools/<tool>/`：工具特定配置逃生舱（如 `tools/codex/`、`tools/cursor/`）
- `ai.config.js`：ai-jue 统一配置入口（含 MCP/运行策略）
- `.ai/`：本地资产工作区，支持映射并发布为 preset

术语说明：

- 规范名称统一为 `agents`。

进一步说，`ai-jue` 的核心不是让用户学习一套新的内部模型，而是：

1. 尽量复用主流工具已经存在的实践
2. 把不同来源的配置收拢为一套统一资产
3. 再把这套统一资产分发到不同工具
4. 允许在必要时通过 `tools/<tool>` 保留工具私有逃生舱

因此：

- 新项目可以直接从 `.ai/` 和 `ai.config.js` 开始
- 已有 Agent 配置的项目，通过 `apply --dry-run → apply → apply --check` 收回统一资产；当前实现状态见 Developer 文档
- 后续无论扩展新工具还是扩展新通用能力，都尽量不增加用户侧心智负担

### 🎯 多预设组合

```javascript
// ai.config.js
export default {
  presets: ['base', 'my-team-preset']
}
```

多层预设下的 `AGENTS.md` 合并规则：

- 采用分层追加，不做覆盖替换
- 顺序：依赖 preset -> 当前 preset -> `.ai/AGENTS.md` -> 根 `AGENTS.md` -> `ai.config.js.context.global`
- 结构化能力（`rules/commands/...`）仍是对象深合并，后者覆盖前者

统一能力模型的核心输入为：

- `context.global`
- `rules`
- `commands`
- `skills`
- `agents`
- `hooks`
- `mcp.servers`
- `tools.<tool>`

其中：

- `context.global` 采用分层追加
- 结构化能力采用对象深合并
- `hooks` 保留结构化对象，不在核心层提前压平成字符串

### 📁 本地资产扩展

通过 `.ai` 目录添加团队自定义的 Prompt 和 Skills：

```javascript
// ai.config.js
export default {
  presets: ['base'],
  skills: {
    deploy: { prompt: 'Deploy this project using its documented release process.' }
  }
}
```

### 🔌 MCP Server 统一分发

```javascript
// ai.config.js
export default {
  presets: ['base'],
  mcp: {
    servers: {
      'my-db': { command: 'npx', args: ['@myteam/mcp-server-db'] }
    }
  }
}
```

### 👀 Watch 模式

```bash
npx jue apply --all --watch
```

### 🛡️ 智能共存

- `.md` 文件：只更新 `<!-- AI-JUE:START -->` 和 `<!-- AI-JUE:END -->` 包围的区块，保留你的手动修改
- `.json` 文件：深度合并，只添加/更新管理的字段

### 🔄 正反向低成本转换

- 正向：从 `.ai/` / `ai.config.js` 分发到 `.claude`、`.cursor`、`.codex`
- 反向：从已有 `.claude` / `.cursor` 等配置收敛回 `.ai/`

这使得：

- 新项目可以直接采用统一管理
- 老项目也不需要推倒重来
- 团队资产可以在“项目沉淀 -> preset 发布 -> 多工具分发”之间形成闭环

---

## 官方预设

| 预设 | 描述 | 安装 |
|------|------|------|
| **jue-preset-base** | 四个技能用于开发协作、资产抽离、本地复用和跨设备恢复，另含九个编码命令 | `npm i -D jue-preset-base` |

---

## 工作原理

```
ai.config.js          →  加载预设 & 合并配置  →  适配器插件生成文件
┌──────────────┐       ┌───────────────────┐    ┌──────────────────────┐
│ presets: ['base']│ → │  ai-jue-core       │ → │ adapter-claude → CLAUDE.md + .claude/* │
│ mcp: {...}    │      │  (微内核)          │    │ adapter-cursor → AGENTS.md + .cursor/*（project）或 Plugin 树（--artifact plugin） │
│ commands: {}  │      │  配置合并 & 规范化  │    │ adapter-codex  → AGENTS.md + .codex/*  │
└──────────────┘       └───────────────────┘    └─────────────────────────────────────────┘
```

> 详细架构见 [architecture/index.md](packages/docs/architecture/index.md)

---

## CLI 命令

新项目统一使用核心命令 `jue init`、`jue apply`、`jue inspect`（以及按需使用 `jue capability update`、`jue extension validate`）；未实现能力在
[实现状态](packages/docs/developer/implementation-status.md)中标记，不能据此
假定运行时已经可用。

```bash
npx jue init --from claude --yes # 抽离现有 Agent 资产并创建最小配置
npx jue inspect --diagnostics # 只读诊断项目层 Skill 链接
npx jue inspect --extension <pkg> --diagnostics # 诊断 Extension 与 apply 就绪状态
npx jue apply --adapter codex --dry-run # 预览目标变化，不写入
npx jue apply --adapter codex # 为指定 Adapter 生成产物
npx jue apply --all --skip-unsupported # 显式跳过静态不支持能力
npx jue apply --config /path/to/asset-repo --all # 从外部资产仓库应用
npx jue apply --adapter claude --scope user # 写入 Claude Code 的用户原生路径
npx jue apply --all --check --frozen # CI 冻结检查
npx jue apply --all --watch # 监听变化自动重新生成
npx jue apply --adapter cursor --artifact plugin # 生成 Cursor 可分发 Plugin
npx jue capability update # 更新外部 Capability reference
npx jue extension validate <path-or-pkg> [--load] # 校验 Extension 包元数据与加载
```

> **历史命令（deprecated）**：`jue format`、`jue validate`、`jue check`、`jue list`、`jue create-preset` 均已标注 deprecated，运行时会输出废弃告警，并计划在**下一主版本移除**。新项目请统一使用 `jue init`、`jue apply`（含 `--check`）与 `jue inspect`。

---

## 创建自己的预设

Preset 是一个标准的 npm 包（包含 `package.json` 与能力目录，完整规范见
[creating-a-preset.md](packages/docs/guide/creating-a-preset.md)）。手动创建最小包结构：

生成的预设结构：

```
jue-preset-my-team/
├── package.json
├── AGENTS.md            # 全局系统上下文/强约束
├── skills/              # 技能资产
├── commands/            # 自定义命令
├── rules/               # 项目规则
├── agents/              # 自定义代理
├── hooks/               # 生命周期钩子
└── tools/
    ├── codex/
    └── cursor/          # 工具特定配置（MCP 等）
```

发布到 npm 后，团队成员只需：

```bash
npm install -D jue-preset-my-team
# ai.config.js → presets: ['my-team']
npx jue apply --all
```

> 详细指南见 [creating-a-preset.md](packages/docs/guide/creating-a-preset.md)

---

## 发布流程

本项目采用「本地生成版本与标签 → GitHub Actions 自动发布」模式。

```bash
npm run release
```

`npm run release` 现在会先触发 `prerelease` 钩子，自动执行：

```bash
npm run release-gate:v1.1
```

门禁检查包含：

1. 全仓构建（`npm run build`）
2. 全量测试（`npm test`）
3. 文档构建（`npm run docs:build`）
4. 包一致性检查（`check-consistency`）
5. base 双语结构检查（`check-base-i18n`）
6. base/internal 自举 smoke（`smoke-apply`）
7. 发布包隐私扫描（`npm run privacy-scan:release`）
8. 生产依赖安全审计（`npm audit --audit-level=high --omit=dev`）
9. 发布必要文件检查（`release-note.md`、`packages/ai-jue/CHANGELOG.md`）

门禁通过后，`release` 命令继续自动完成：

1. 基于 `git diff` 检测有变更的包
2. 交互式选择版本策略（patch/minor/major）
3. 生成 CHANGELOG、创建 tag 并推送

触发发布的关键条件：

1. 合并/推送到 `main`
2. 本次变更包含 `release-note.md`（见 [release.yml](.github/workflows/release.yml) 的 `on.push.paths`）

满足条件后，GitHub Actions 自动执行 npm 发布（OIDC Trusted Publishing）。

新包首次发布时，维护者先用 npm 登录会话执行一次 `npm stage publish --access public`，
npm 自动公开占位版本。维护者在 Staged Packages 中核对实际版本并通过双重认证批准发布，再在该包的 npm 设置中添加 GitHub Actions Trusted
Publisher，仓库填写 `zenHeart/ai-jue`，工作流填写 `release.yml`，并允许
`npm publish`。后续版本由上述工作流使用短时 OIDC 凭据发布。

---

## 路线图

- [x] **v0.1** — MVP：`apply` 命令 + 项目自举
- [x] **v0.2** — `init` / `check` / `extends` / 官方预设
- [x] **v1.0** — `create-preset` 命令 + 完整文档
- [x] **v2.0** — `--watch` 模式 + 多 Adapter 统一执行器
- [ ] **VS Code 扩展** — 仓库内存在 `private` 未发布原型（`packages/vscode-extension`），尚未正式发布
- [ ] **未来** — 可视化配置工具、高级配置语言、更多工具集成

> 完整路线图见 [TODO.md](TODO.md)

---

## 贡献

欢迎贡献！本地开发环境搭建、构建测试、调试方法等详见 **[DEVELOPER.md](DEVELOPER.md)**。

1. Fork 本仓库
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交修改 (`git commit -m 'feat: add amazing feature'`)
4. 推送分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

- 🐛 [报告问题](https://github.com/zenHeart/ai-jue/issues)
- 💡 [功能建议](https://github.com/zenHeart/ai-jue/discussions)
- 📦 [创建预设](packages/docs/guide/creating-a-preset.md)

---

## License

[MIT](LICENSE)

<div align="center">

**定义 AI 开发的工程化范式，让一流经验跨越工具与项目的鸿沟** 🚀

</div>
