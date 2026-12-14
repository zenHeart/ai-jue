# 日常使用手册

本页按真实任务组织 Jue 的常用流程。用户维护一份能力来源，Jue 负责解析、校验和
适配，目标 Agent 的差异由 Adapter 吸收。

## 从现有项目开始

先抽离已有资产，再适配到目标 Agent：

```bash
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

`--dry-run` 与 `--check` 都是只读操作。正式 `apply` 原子写入 Artifact，并调用
Adapter 的原生确认路径。

## 管理能力资产

| 需求 | 放置位置 | 示例 |
| --- | --- | --- |
| 可复用团队能力集 | Preset 包 | `jue-preset-team/skills/review/` |
| 项目自有资产 | `.ai/` | `.ai/rules/release.md` |
| 单个外部来源 | `ai.config.js` 的 `capabilities` | npm 或 GitHub Capability 引用 |
| 目标私有设置 | `tools.<target>` | `tools.hermes.cron` |

新增 Skill、Rule、Command、Agent、Hook 或 MCP server 后，先预览受影响目标：

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

Preset 变化时，一起提交 Preset 版本和消费项目的 lock。外部 Capability 首次解析
会记录到 `ai-jue.lock`；提交该 lock，其他设备才能恢复同一来源。

## 同一能力接入多个 Agent

```bash
npx jue apply --all --dry-run
npx jue apply --all
npx jue apply --all --check
```

静态不支持能力默认使整次执行失败。确认影响后显式跳过：

```bash
npx jue apply --all --skip-unsupported
```

被跳过的能力名称和数量会打印为结构化告警；其他错误仍失败。

## 提升到用户空间

```bash
npx jue apply --adapter claude --scope user --dry-run
npx jue apply --adapter claude --scope user
npx jue apply --adapter claude --scope user --check
```

配置仍从当前项目或 `--config` 指定的资产仓库解析，Artifact 写入目标 Agent 的
用户原生路径。支持矩阵和边界见[提升到用户空间](./user-scope-and-reuse.md)。

## 使用外部资产仓库

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue apply --config /path/to/asset-repo --adapter codex
npx jue inspect --config /path/to/asset-repo --extension ai-jue-adapter-codex --diagnostics
```

`--config` 接受配置文件或目录。Preset、`.ai/`、Capability 与 lock 从配置根解析，
Artifact 仍写入当前项目或用户根。

## 跨设备恢复

已绑定设备运行 `jue apply --sync`。从完整资产仓恢复时，按下面的步骤操作。

将 `ai.config.js`、`.ai/`、Preset 来源、`package.json`、包 lock 和存在时的
`ai-jue.lock` 纳入版本控制。不要同步凭据、会话、缓存或 `node_modules/`。

```bash
npm ci
npx jue apply --adapter claude --scope user --dry-run --frozen
npx jue apply --adapter claude --scope user --frozen
npx jue apply --adapter claude --scope user --check --frozen
```

`--frozen` 失败时停止，不自动更新 lock。完整流程见[跨设备同步](./cross-device-sync.md)。

## 诊断与修复

```bash
npx jue inspect --diagnostics
npx jue inspect --extension ai-jue-adapter-claude --diagnostics
```

| 现象 | 处理路径 |
| --- | --- |
| 没有选中目标 | 使用 `--adapter`，或在 `extensions` 与 `targets` 中声明目标 |
| Adapter 未安装 | 安装对应 `ai-jue-adapter-*` 包，再重跑只读命令 |
| check 报告漂移或冲突 | 查看路径与 ownership，决定保留人工修改还是重新 apply |
| 静态能力不支持 | 查看目标支持画像；确认后使用 `--skip-unsupported` |
| `--frozen` 失败 | 检查 `ai-jue.lock` 与依赖版本，不静默更新 |
| 显示 `unconfirmed` | 检查目标原生确认路径，再决定是否接受结果 |

## 完整循环

```text
编辑 Preset / .ai / ai.config
          ↓
jue apply --dry-run       查看差异
          ↓
jue apply --check         检查漂移与授权
          ↓
jue apply                 原子写入
          ↓
jue inspect --diagnostics 读取诊断证据
```

完成标准是预览经过复核、check 退出码为 0，且目标 Agent 能实际发现生成后的能力。
