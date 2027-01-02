# RFCs

RFC 记录会改变公共合同、Canonical、Adapter 或 Extension 机制的方案。实现细节和
普通待办不需要 RFC。

按[架构设计原则](../../architecture/principles.md)评审用户路径、现有机制的复用、资产归属、恢复方式和实际调用证据。

## 状态

| 状态 | 含义 |
| --- | --- |
| `Proposed` | 可讨论，不得作为已接受合同实现 |
| `Accepted` | 架构决策已接受，可以进入 Roadmap |
| `Implementing` | 正在实现，必须链接状态和测试 |
| `Implemented` | 实现、验证和文档均完成 |
| `Rejected` | 不采用，保留理由 |
| `Superseded` | 被新 RFC 替代 |

## 清单

| RFC | 状态 | 决策 |
| --- | --- | --- |
| [RFC-0001：最小转换模型](0001-minimal-conversion-model.md) | Accepted | 单一管线、两类适配职责、Extension 注册 Adapter |
| [RFC-0002：Plugin / Bundle Artifact 的 apply 合同](0002-plugin-artifact-apply.md) | Implemented | CLI/`targets` 与四 Agent plugin 路径已接线；OpenClaw `compatible-bundle` 委托 Claude/Codex；Hermes thin `skill-plugin` 已落地 |
| [RFC-0003：apply 作用域与目标根](0003-apply-scope-target-root.md) | Implemented | project/user 显式作用域；Core 授权根，Adapter 生成目标原生相对路径 |
| [RFC-0004：项目层 cross-tool 链接模式的 inspect 合同](0004-inspect-link-pattern.md) | Implemented | `jue inspect --diagnostics` 只读报告破损、降级、仓库内和仓库外 Skill 链接 |
| [RFC-0005：directoryPerItem 孤儿条目删除](0005-directory-per-item-prune.md) | Superseded | RFC-0010 要求删除前核验归属、完整基线和本次授权 |
| [RFC-0006：同一运行时的 Skill 碰撞规划](0006-skill-same-runtime-collision.md) | Proposed | Adapter 提供发现根证据，Core 在写入前规划同名碰撞 |
| [RFC-0007：Hermes Cron Capability 边界](0007-hermes-cron-capability.md) | Accepted | Hermes 定时任务留在 `tools.hermes.cron`，由 workspace Adapter 写入 `cron/jobs.json` |
| [RFC-0008：Extension-owned Capability Registry](0008-extension-owned-capability-registry.md) | Implemented | 命名空间 Capability 通过 immutable registry 复用同一 Canonical DSL、schema、loader、merge 和 lock 管线 |
| [RFC-0009：Adapter Read 合同](0009-adapter-read-contract.md) | Implemented | 显式 Artifact 优先，目标私有读结果通过调用方输出容器返回 |
| [RFC-0010 · Jue 3.0 共享资产与运行时分离](0010-shared-assets-and-runtime.md) | Implementing | 按资产授权，项目与用户运行状态隔离，跨设备重建，单一新合同 |
| [RFC-0011：Workflow Capability 边界](0011-workflow-capability-boundary.md) | Implemented | Workflow 通过 Extension-owned Capability 组合；未声明 Adapter ownership 时 Core fail-closed；Grok 保持独立 3.2.8 Adapter 边界 |

## 新 RFC 必需章节

背景、目标/非目标、候选方案、决策、详细合同、安全、兼容/迁移、验收标准和未决
问题。Accepted RFC 必须进入 Roadmap；Implemented 前必须有可重复验证证据。
