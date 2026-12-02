# 优化任务池

状态：`ready`、`in-progress`、`blocked`、`done`、`deferred`。

优先级：P0 直接阻塞架构目标；P1 高价值低风险；P2 后续增强。

| ID | 优先级 | 状态 | 任务 | 完成标准 |
| --- | --- | --- | --- | --- |
| A-001 | P0 | done | 收敛 Capability 定义 SSOT | 类型、顺序、schema 键只有一处权威定义；Core/CLI 全部迁移；契约测试通过 |
| A-002 | P0 | done | 移除 Artifact 选择内置目标表 | `artifact-kind.ts` 不再包含具体 Agent 分支；所有内置 Adapter 由 metadata 驱动；外部兼容合同有测试 |
| A-003 | P1 | done | 归一 Hook 平台字段 | Canonical 只使用 `commandWindows`；`scriptWindows` 仅为输入兼容别名；Claude/Codex、文档、测试全部迁移 |
| A-004 | P0 | done | 测试 hermetic 化 | Vitest 默认禁止真实安装；非安装用例注入 runtime；guard 自测使用假 npm；依赖文件不变 |
| A-005 | P1 | done | 统一 Markdown frontmatter 解析 | Core/Preset/Cursor/Hermes/OpenClaw 共用 parser；BOM、CRLF、null、非法 YAML 与正文空白均有回归 |
| A-006 | P1 | done | 统一路径安全原语 | Artifact/Source/Support/confirm 共用校验；symlink、Windows、dangling root 与旧 lock 兼容均有回归 |
| A-007 | P1 | ready | 拆解 `apply.ts` 深模块 | 发现、安装、选择、执行、watch 分责；handler 只编排；公开行为不变 |
| A-008 | P0 | done | Adapter 发现元数据化 | 删除 Host 别名/指示器表；受信 catalog；第三方发现；本地路径与 footprint 安装兼容 |
| A-009 | P0 | blocked | 动态 Canonical DSL | 需先完成 VNext R0 合同；通用 envelope + 注册 schema；未知类型 fail closed |
| A-010 | P1 | blocked | 目标版本探测与策略协商 | Adapter 报告版本与能力证据；未知版本不假定兼容 |
| A-011 | P2 | deferred | 删除历史 CLI 命令 | `format/validate/check/list/create-preset` 调用方迁移完成后删除 |
| A-012 | P0 | done | 建立架构防回归检查 | AST 检查 Core/Adapter 依赖方向、CLI 越界导入与具体目标表；legacy 例外冻结 |
| A-013 | P1 | ready | 文档基线自动核对 | 测试数量、包版本、实现状态来自单一验证产物 |
| A-014 | P1 | done | 整合多目标事务补丁 | 全目标预检、跨根祖先优先回滚、未就绪零写入、confirm 异常可见 |
| A-015 | P2 | ready | 命令结果对象化 | 命令返回结构化结果，退出码只在 CLI 边界设置，消除 `process.exitCode` 隐式耦合 |
| A-016 | P0 | done | 所有权的运行时强制执行 | managed-block 严格原地替换；merged-keys 必需 ownedKeys；越权/ symlink 零写入 |
| A-017 | P0 | done | 配置加载 fail closed | 损坏配置抛出 `ConfigError`；安全消息不回显秘密；apply/inspect/watch 均零继续执行 |
| A-018 | P1 | done | mergedJson 托管键删除 | 带 key 替换/删除托管子树；无 key 保持 whole-file 深合并；非法根值 fail closed |
| A-019 | P1 | done | 扁平 Markdown 孤儿清理 | rules/commands/agents 重命名或删除后生成带 hash 的 delete；非 Markdown 保留 |
| A-020 | P1 | done | 目录删除漂移防护 | 目录 tree hash 纳入 beforeHash；嵌套内容/名称/symlink/特殊文件漂移均 fail closed |
| A-021 | P1 | done | unsupported/degraded 执行语义 | unsupported 写入前阻塞 exit 2；degraded 结构化警告；多目标零写入 |
| A-022 | P1 | done | apply/inspect 共享 WriteContext | 单一 resolver；委托懒加载；显式 root/baseDir 统一；compatible-bundle 诊断通过 |
| A-023 | P1 | done | Read 合同统一 | 显式 artifactKind 优先；目标私有读结果使用统一 outbox；五 Adapter 与 fixture 调用方完成迁移 |
| A-024 | P2 | ready | Skill 诊断根元数据化 | Core 不再硬编码 Agent Skill 根；inspect 聚合 Adapter 证据 |
| A-025 | P2 | done | 移除 CLI 的 Codex 运行时依赖 | CLI 仅依赖 Core；release contract 禁止 dependencies/optionalDependencies 包含 Adapter |
| A-026 | P2 | done | 解除 Preset/Capability Source 循环依赖 | contracts/loaders 分层；静态导入；CommonJS import graph 无环 |
| A-027 | P2 | done | 文档 RFC 合同动态化 | 目录对称、索引精确匹配、默认配置侧栏 AST 门禁，自动覆盖后续 RFC |

## 待确认事项

| ID | 事项 | 阻塞范围 | 建议 |
| --- | --- | --- | --- |
| Q-001 | VNext 动态 DSL 的最终 envelope 字段 | A-009、A-010 | 以 #44 R0 合同为准，先写 RFC/ADR 再实现 |
| Q-002 | 历史 CLI 命令的删除版本 | A-011 | 下一主版本删除，当前只停止扩展并标注 deprecated |
| Q-003 | 外部 Adapter 省略 metadata 的兼容期限 | A-002、A-008 | 保留一个通用 `project` fallback，删除目标专用 fallback |

## 已完成

| ID | 结果 |
| --- | --- |
| B0 | 隔离 worktree 与干净基线建立，700 测试通过 |
