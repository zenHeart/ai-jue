# 架构决策记录

本目录记录只影响内部工程结构、不改变用户合同的决策。涉及公共 Capability、Canonical DSL、Extension API 或 CLI 合同的决策仍进入 `packages/docs/developer/rfcs/`。

| ADR | 状态 | 决策 |
| --- | --- | --- |
| [ADR-0001：架构降熵批次协议](0001-architecture-entropy-batches.md) | Accepted | 每批必须完成迁移、删除、复审、验证和防回归 |
| [ADR-0002：Capability 定义单一事实源](0002-capability-definitions-ssot.md) | Accepted | 类型、顺序、Canonical 键与 loader 索引统一派生 |
| [ADR-0003：Artifact 选择由 Adapter metadata 驱动](0003-artifact-selection-metadata.md) | Accepted | 删除具体 Agent fallback，仅保留通用 project 兼容 |
| [ADR-0004：Hook Windows 字段统一为 commandWindows](0004-hook-windows-field.md) | Accepted | 唯一 Canonical 字段，scriptWindows 仅作输入兼容别名 |
| [ADR-0005：测试默认禁止真实 Adapter 安装](0005-hermetic-tests.md) | Accepted | Vitest guard + 注入 installer + 假 npm 故障注入 |
| [ADR-0006：配置加载 fail closed](0006-config-fail-closed.md) | Accepted | typed ConfigError、安全错误消息、watch 失败不启动 |
| [ADR-0007：mergedJson 托管键替换与 whole-file 深合并](0007-merged-json-ownership.md) | Accepted | 带 key 替换/删除，无 key 深合并 |
| [ADR-0008：扁平 Markdown 能力孤儿清理](0008-flat-markdown-orphan-cleanup.md) | Accepted | 删除/重命名收敛，保留非 Markdown 文件 |
| [ADR-0009：目录删除漂移防护](0009-directory-delete-drift.md) | Accepted | tree hash、raw symlink bytes、特殊文件 fail closed |
| [ADR-0010：Markdown frontmatter 统一解析](0010-canonical-frontmatter.md) | Accepted | Core/Preset/Adapter 共用 parser，保留各自正文合同 |
| [ADR-0011：路径安全单一事实源](0011-path-safety-ssot.md) | Accepted | Artifact/Source/Support/confirm 共用路径与 symlink 校验 |
| [ADR-0012：多目标 apply 事务边界](0012-transactional-multi-target-apply.md) | Accepted | 全目标预检、跨根回滚、未就绪零写入、confirm 错误可见 |
| [ADR-0013：apply 与 inspect 共享 Adapter 上下文](0013-shared-adapter-write-context.md) | Accepted | 单一 resolver、懒加载委托、显式 root/baseDir 统一 |
| [ADR-0014：Preset 与 Capability Source 无环依赖](0014-preset-capability-source-acyclic.md) | Accepted | contracts/loaders 分层、静态依赖、CommonJS 循环门禁 |
| [ADR-0015：Adapter 发现与选择由 metadata 驱动](0015-adapter-discovery-metadata.md) | Accepted | 受信 catalog、本地路径身份、生成式 footprint 快照 |
| [ADR-0016：跨包架构边界由 AST 测试强制执行](0016-enforceable-package-boundaries.md) | Accepted | Core/Adapter 依赖方向、CLI 目标表与 legacy 例外门禁 |
| [ADR-0017：Artifact 所有权在 Core 执行前强制执行](0017-runtime-ownership-enforcement.md) | Accepted | managed-block 原地替换、merged-keys 必需 ownedKeys、symlink fail closed |
| [ADR-0018：CLI 运行时独立于具体 Adapter](0018-cli-adapter-runtime-independence.md) | Accepted | 删除 Codex 运行时依赖，发布合同禁止 Adapter 依赖 |
| [ADR-0019：RFC 文档合同从目录动态派生](0019-dynamic-rfc-documentation-contract.md) | Accepted | 目录对称、索引精确匹配、默认配置侧栏 AST 门禁 |
| [ADR-0020：unsupported 阻塞，degraded 结构化降级](0020-capability-execution-semantics.md) | Accepted | 写入前阻塞、结构化警告、多目标退出码一致 |
