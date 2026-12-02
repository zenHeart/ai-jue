# 架构审计基线

> 快照：2026-12-02，worktree `refactor/architecture-entropy`，起点 `ec6b626`。

## 1. 模块地图

| 模块 | 职责 | 允许依赖 |
| --- | --- | --- |
| `packages/ai-jue-core` | Canonical 合同、Capability Registry、ArtifactChange、Core Executor、共享映射与安全原语 | Node.js、zod、deepmerge、js-yaml |
| `packages/ai-jue` | CLI Host：配置、Preset/Capability 解析、Extension 加载、目标选择、apply/inspect 编排 | `ai-jue-core`；运行时按需加载 Extension |
| `packages/ai-jue-adapter-*` | 单个 Agent 的 Native ⇄ Canonical 转换与原生确认 | `ai-jue-core` |
| `packages/jue-preset-*` | 声明式能力资产与内部治理资产 | 无运行时依赖 |
| `packages/docs` | VitePress 文档站 | 构建工具 |
| `packages/vscode-extension` | 未发布原型 | 独立产品边界 |

```mermaid
flowchart LR
  CLI[ai-jue CLI] --> CORE[ai-jue-core]
  ADAPTERS[ai-jue-adapter-*] --> CORE
  CLI -. 受信加载 .-> ADAPTERS
  PRESETS[jue-preset-*] -. 声明式输入 .-> CLI
  DOCS[packages/docs] --> PRESETS
```

理想依赖方向是 `Adapter -> Core`、`CLI -> Core`、`CLI -> 动态 Extension`。当前 `ai-jue/package.json` 仍把 `ai-jue-adapter-codex` 作为运行时依赖，这是需要删除的宿主耦合。

## 2. 状态所有权

| 状态 | 权威所有者 | 当前问题 |
| --- | --- | --- |
| 项目配置 | CLI `config.ts` / `resolver.ts` | `resolveFinalConfig()` 返回混合 `MergedConfig`，Canonical 投影分散到各入口 |
| Canonical 文档 | Core `canonical-document.ts` | 六类字段与类型在多个文件重复定义 |
| Capability Registry | Core `CapabilityRegistry` | 每轮只读快照正确，但内置类型仍特殊 |
| Capability lock | CLI `capability-source/index.ts` | 与 Preset 解析、Source 解析耦合较深 |
| Artifact 计划 | Adapter `write()` 返回 `ArtifactChange[]` | CLI 仍保留 Artifact 类型 fallback 表 |
| 磁盘执行状态 | Core Executor | 单根原子性完整；多根事务改动尚未提交 |
| 原生确认 | Adapter `confirm()` | 无目标版本探测与策略协商 |
| 目标私有配置 | CLI `tools.<target>` → `WriteContext` | 部分 Adapter 自行读取 `process.platform` 和环境变量 |
| 进程全局状态 | i18n、logger、`process.exitCode`、require cache | 命令并行测试和组合调用存在隐式耦合 |

## 3. 重复实现与平行事实源

| ID | 重复语义 | 位置 | 风险 |
| --- | --- | --- | --- |
| D-01 | 六类 Capability 类型、顺序、schema 键 | `extension-host.ts`、`capability-ref.ts`、`canonical-document.ts`、`config.ts`、`core-apply.ts` | 新增/修改能力需要同步多处 |
| D-02 | Adapter 别名、发现线索、Artifact 默认值和别名 | `commands/apply.ts`、`artifact-kind.ts`、各 Adapter `metadata` | CLI 与 Adapter 元数据漂移 |
| D-03 | Hook Windows 字段（已修复） | Canonical 统一 `commandWindows`；`scriptWindows` 仅为输入兼容别名 | 下一主版本删除别名 |
| D-04 | Markdown frontmatter 解析 | Core `frontmatter.ts`、CLI `preset.ts` | 解析规则可能不一致 |
| D-05 | 路径边界与 symlink 校验 | Core `file-io.ts`/`core-executor.ts`、CLI `capability-source/index.ts` | 安全规则重复实现 |
| D-06 | npm 包定位与版本读取 | `extension-loader.ts`、`preset.ts`、`capability-source/index.ts` | 解析优先级与错误语义分散 |
| D-07 | 旧 CLI 与新核心命令 | `cli.ts` 同时注册 `format/validate/check/list/create-preset` | 双入口长期并存 |
| D-08 | 测试依赖安装 | `commands/apply.test.ts` 部分用例未注入 runtime | `npm test` 会改写根 `package.json`/lockfile |

## 4. 规范偏离

| ID | 偏离 | 证据 | 目标状态 |
| --- | --- | --- | --- |
| N-01 | Core/CLI 包含具体 Capability 分支 | `extension-host.ts:8-15`、`canonical-document.ts:115-125` | 类型与 schema 由注册表驱动 |
| N-02 | CLI 包含具体 Agent 表 | `commands/apply.ts:93-137` | 目标发现完全由 Adapter metadata 驱动 |
| N-03 | Artifact 选择包含内置 fallback | `artifact-kind.ts:63-121` | 只消费 Adapter metadata |
| N-04 | `apply.ts` 承担发现、安装、选择、执行、watch、交互等职责 | `commands/apply.ts` 超过 1100 行 | 拆为深模块，CLI handler 只编排 |
| N-05 | 测试非 hermetic | 基线 `npm test` 修改根依赖文件 | 测试默认零真实安装、零网络 |
| N-06 | 进程全局状态参与命令语义 | `process.exitCode`、i18n、logger、require cache | 命令返回结果对象，CLI 边界设置退出码 |
| N-07 | 架构规则缺少自动检查 | 无依赖边界 lint/CI | 类型、AST、契约测试和 CI 防回归 |
| N-08 | 文档基线与实际测试数量漂移 | 文档 701+3 skipped，基线实测 700 | 文档从验证产物生成或一致性检查 |

## 5. 技术方案清单

| 方案 | 评价 | 决策 |
| --- | --- | --- |
| npm workspaces + Turbo | 适合当前 monorepo，构建图清晰 | 保留 |
| TypeScript CommonJS | 与 Node/Extension 加载方式匹配 | 保留，逐步收紧公开入口 |
| Zod schema | 已验证可用，但内置 schema 与 Registry 耦合 | 保留，后续统一注册入口 |
| 声明式 Capability mapping | 能减少 Adapter 重复代码 | 保留 |
| 进程内 Extension guard | 有真实价值，但不是沙箱 | 保留并诚实命名，不扩大安全承诺 |
| Adapter 原生 `confirm()` | 区分文件生成与运行时可用 | 保留并扩展版本探测 |
| VitePress 文档站 | 中英文合同需要同步 | 保留 |

## 6. 优先治理顺序

1. 先消除 SSOT 违规：Capability 定义、Artifact metadata、Hook 字段。
2. 修复测试副作用，建立可信行为基线。
3. 拆解 CLI Host 的深模块边界，移除具体目标分支。
4. 统一 frontmatter、路径安全和包解析原语。
5. 建立依赖边界与架构契约检查。
6. 在旧合同稳定后推进 VNext 动态 DSL 与版本协商。
