# 架构降熵进度

本目录记录 ai-jue 的系统性重构进度、架构决策和优化任务池。它不是用户文档，不进入 VitePress 导航。

## 目标

在保持现有用户体验和对外契约的前提下，逐步收敛到：

- 每种核心概念只有一个权威实现。
- Core 只保留通用机制，不包含具体 Agent 或 Capability 分支。
- Adapter 通过稳定 metadata 描述目标能力，CLI 不维护平行目标表。
- 新实现落地时同步迁移调用方并删除被替代实现。
- 关键架构规则由类型、契约测试和 CI 自动执行。

## 当前基线

- Worktree：`.worktrees/architecture-entropy`
- Branch：`refactor/architecture-entropy`
- 起点：`ec6b626`
- `npm test`：85 files / 700 passed
- `npm run check-consistency`：11 packages consistent
- `npm audit --omit=dev --audit-level=high`：0 vulnerabilities
- 全依赖树审计：13 vulnerabilities（3 low / 5 moderate / 4 high / 1 critical）

## 工作约束

1. 每批只解决一个完整问题，形成“扫描 → 方案 → 基线 → 迁移 → 删除 → 复审 → 验证 → 防回归”的闭环。
2. 不建立没有调用方迁移的新抽象或新目录。
3. 保留有真实调用方或明确契约要求的兼容层，并为兼容层记录删除条件。
4. 每批有效改进独立 commit。
5. 需要产品决策或破坏性迁移的事项进入任务池，不阻塞其他独立任务。

## 当前批次

- [x] B0：建立隔离 worktree 与干净基线。
- [x] B1：建立架构审计、ADR 与优化任务池。
- [x] B2：收敛 Capability 定义单一事实源。
- [x] B3：移除 Artifact 选择的内置目标表。
- [x] B4：归一 Hook 平台字段并迁移旧实现。
- [x] B5：测试 hermetic 化。
- [x] B6：配置加载 fail closed。
- [x] B7：mergedJson 托管键收敛。
- [x] B8：扁平 Markdown 孤儿清理。
- [x] B9：目录删除漂移防护。
- [x] B10：统一 Markdown frontmatter 解析。
- [x] B11：统一路径安全原语。
- [x] B12：整合多目标 apply 事务补丁。
- [x] B13：统一 apply 与 inspect Adapter 上下文。
- [x] B14：解除 Preset 与 Capability Source 循环依赖。
- [x] B15：Adapter 发现元数据化。
- [x] B16：建立跨包架构防回归检查。
- [x] B17：Artifact 所有权运行时强制执行。
- [x] B18：移除 CLI 的 Codex 运行时依赖。
- [x] B19：文档 RFC 合同动态化。
- [x] B20：统一 unsupported/degraded 执行语义。
- [x] B21：统一 Adapter Read 合同与目标私有输出容器（RFC-0009）。

## 索引

- [架构审计](audit.md)
- [优化任务池](tasks.md)
- [架构决策记录](decisions/README.md)
