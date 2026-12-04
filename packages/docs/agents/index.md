# Agent 支持画像

本目录分别记录目标 Agent 的官方能力表面、Jue 理想映射与当前实现状态。它不重新
定义 [Canonical](../specs/canonical-model.md) 或
[Extension](../architecture/index.md) 协议。

## 统一成熟度

| 层级 | 含义 |
| --- | --- |
| Read | Agent 原生配置 → Canonical DSL |
| Write | Canonical DSL → Agent 原生表示 |
| Artifact | 生成并维护目标 Config / Plugin / Bundle |
| Confirm | 通过目标官方 CLI、解析器或真实读取路径验证；目标没有原生校验器时明确返回 `unconfirmed` |

状态统一使用：

- **Implemented**：已有代码、验证证据和明确的确认结果。确认结果可以是 `confirmed` 或 `unconfirmed`，两者含义见对应 Agent 画像。
- **Partial**：仅覆盖明确列出的子集。
- **Planned**：目标合同已定义，尚未实现。
- **Unsupported**：目标官方不支持或明确不纳入。
- **Unverified**：官方事实或运行态证据不足。

## 当前目标

| Agent | Read | Write | Artifact | Confirm |
| --- | --- | --- | --- | --- |
| [Claude Code](claude-code.md) | Implemented | Implemented | Implemented | Implemented |
| [Codex](codex.md) | Implemented | Implemented | Implemented | Implemented |
| [Cursor](cursor.md) | Implemented | Implemented | Implemented | Implemented |
| [OpenClaw](openclaw.md) | Implemented | Implemented | Implemented | Implemented |
| [Hermes](hermes.md) | Implemented | Implemented | Implemented | Implemented |
| Antigravity / Agy | Unverified | Unverified | Unverified | Unverified |

OpenClaw / Hermes 的 Artifact 覆盖 workspace 与可安装聚合形态
（`compatible-bundle` / thin `skill-plugin`）。各 Agent 的官方能力表面
与 Canonical 映射边界见对应画像表。

Antigravity / Agy 当前没有仓库内 Adapter 或原生读写确认证据，能力核验跟随
[Issue #30](https://github.com/zenHeart/ai-jue/issues/30)。本仓库中的 `agy` CLI
会话不能替代 Adapter 的 Read、Write、Artifact、Confirm 证据。
