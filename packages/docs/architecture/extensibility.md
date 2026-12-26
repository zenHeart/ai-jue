# 可扩展性与自举原则

ai-jue 的扩展目标是让新增 Capability、Agent 和 Artifact 形态都复用同一条转换链，
不要求 Core、CLI 或既有 Adapter 为每个新目标增加特异性分支。

## 1. 语义角色

系统使用六个稳定概念承载扩展合同。Agent 和 Plugin 是其中的目标角色与产物形态，
不是另一套并行运行时。

| 角色 | 责任 | 扩展归属 |
| --- | --- | --- |
| Capability | 一个可被 Agent 使用的原子能力 | Canonical DSL 或 Extension-owned Capability registry |
| Agent | 需要被适配的宿主环境 | Adapter metadata 与原生映射 |
| Adapter | 将 Capability 在 Canonical DSL 与 Agent 原生表面之间转换 | Extension |
| Artifact | Agent 实际消费的能力集合或物理产物 | Adapter 声明的 Artifact strategy |
| Preset | 按 DSL 约定组合、版本化和分发 Capability | Preset package |
| Extension | 向 Jue 注册 Adapter、Capability mapping 和 Artifact strategy 的可执行包 | npm package |

Agent 是适配目标的身份。Adapter 是目标与语义之间的转换边界。Plugin、Bundle、配置
文件和目录都属于 Artifact 的具体形态。Preset 负责声明式资产组合，Extension 负责
执行式能力扩展，二者保持独立信任边界。

## 2. 不变量

### 2.1 Core 只提供机制

Core 负责 Canonical 数据校验、扩展注册、Artifact 差异、授权、原子执行、回滚和
确认结果。Core 不知道 Claude、Codex 或任何其他 Agent 的名称、目录、CLI
命令和 Plugin 规则。

### 2.2 Adapter 自描述

Adapter 必须通过公开合同声明自身的 Agent identity、配置键、别名、Artifact kind、
默认 Artifact、发现线索、Capability 支持级别和确认方式。CLI 根据这些元数据工作，
不维护第二份 Agent 表。

### 2.3 Capability 通过注册扩展

六类内置 Capability 继续提供跨 Agent 的公共基线。Extension 可以注册自己的
Capability schema、来源加载器、合并策略和 Adapter mapping。扩展 Capability 使用
命名空间，经过同一个 Canonical 中间层和同一套 ArtifactChange 合同，不得通过新增
目标专用顶层字段绕过 Core。

### 2.4 Artifact 通过策略组合

一个 Adapter 可以声明多个 Artifact strategy。strategy 负责把 Capability mapping
组合成目标产物差异，并声明 scope、所有权、风险、授权和确认路径。聚合 Plugin 或
Bundle 由策略组合已有 mapping，不能通过导入另一个具体 Agent 包形成隐式耦合。

### 2.5 Extension 可包含多个 Adapter

Extension 是可执行扩展包，不等于单个 Agent。一个包可以注册多个 Adapter。用户按
Adapter identity 选择目标，Core 对每个 Adapter 分别解析目标环境、执行差异和确认。

### 2.6 自举闭环

ai-jue 自身使用与外部用户相同的机制：

```text
jue-preset-internal
        ↓
commands / rules / skills / hooks / agents
        ↓
jue.config.js + Canonical DSL
        ↓
Extension / Adapter
        ↓
Jue 项目的开发 Artifact
```

内部治理规则、Adapter 创建规范、测试合同和文档合同必须由 Preset 与 Extension
提供，而不是通过 CLI 中的项目名称、路径或目标分支硬编码。

### 2.7 研发能力集

为了让新能力和新 Agent 以最小认知成本进入同一条链路，ai-jue 自身提供以下可复用
能力：

| 能力 | 统一入口 | 作用 |
| --- | --- | --- |
| Adapter 创建 | `jue-preset-internal/skills/adapter-creator` | 约束能力映射、Artifact 生成、往返和原生确认设计 |
| Adapter 合同测试 | `ai-jue-core/testkit` | 复用等价性、幂等、字段保留、安全和差异结构测试 |
| Artifact 执行 | `ai-jue-core` 的 `ArtifactChange` 与 Core executor | 统一授权、路径边界、原子写入和回滚 |
| Extension 校验 | `jue inspect --extension` | 校验 npm Extension 元数据、加载安全和真实 fixture |
| 预览与 CI | `jue apply --dry-run`、`jue apply --check` | 在写入前查看差异，在 CI 中验证漂移和确认状态 |
| 规范同步 | `jue-preset-internal` 的治理规则与文档合同 | 让 README、Architecture、Reference、Spec 和实现状态保持同源 |

当前 `ai-jue-core@3.2.6` 的 `ai-jue-core/testkit` 在每个用例结束时清理自己创建的临时目录，包括断言失败的情况。原生样例目录由调用方保留。需要核对生成文件时，在 `confirmNatively` 返回前完成读取。

从 `ai-jue-core/testkit` 引入 `defineOutputLifecycleSuite`，提供已构建的 CLI 入口、已安装的 Extension、两份完整配置和原生路径，可选 JSON 键。用隔离项目核对省略保留、确认退役、恢复及相邻内容。示例见 `packages/ai-jue/test/output-lifecycle.test.ts`。

这些能力属于同一套 Extension 与 Preset 工作流。新增能力应优先复用已有入口，只有
在现有合同无法表达时才提交 RFC 扩展公共机制。

### 2.8 简洁性门禁

可扩展性通过稳定边界实现，不通过增加层数实现。每次扩展遵循以下约束：

- 一个事实只由一个层级负责，Adapter metadata 是目标选择和 Artifact 选择的唯一
  来源；
- Adapter 保持薄层，能力映射使用声明式表和 Core 已有组合器；
- Extension 复用 npm 元数据和现有 API，不创建第二份 manifest、registry 或 IR；
- 只有第二个真实用例证明同一抽象可复用时，才把局部代码提升为公共机制；
- 新目标的正常路径只新增 Extension、Adapter、映射和合同测试，不要求修改 Core
  的目标分支；
- 每个模块只保留一个清晰职责，转换、差异执行、授权和原生确认分别由对应层负责。

代码评审应优先删除重复分支和并行事实源，再考虑新增抽象。任何为了“未来可能”
引入的通用层都必须给出当前第二个真实用例和可执行测试。

## 3. 新增目标的最小闭环

新增 Agent 或 Artifact 形态时，实施者只需要：

1. 创建或复用 Extension package；
2. 注册 Adapter metadata；
3. 为目标声明 Capability mappings 与 Artifact strategies；
4. 复用 Core 的差异执行、权限、回滚和确认合同；
5. 添加 Canonical 往返、幂等、未托管字段、安全和原生确认测试；
6. 更新 Agent profile、Extension 文档和实现状态。

如果必须修改 Core 的目标名称表、CLI 别名表、Artifact 映射表或其他 Adapter 包的
依赖，说明扩展边界仍然存在硬耦合，应先记录为阻塞问题。

## 4. 当前实现审查结果

| 优先级 | 偏差 | 位置 | 完成标准 |
| --- | --- | --- | --- |
| P2 | CLI 仅保留 `claude-code` 单一兼容别名；包发现、metadata 别名与 footprint 均从 Adapter metadata 解析 | `packages/ai-jue/src/adapter-discovery.ts` | 兼容别名退役后删除该分支 |
| P2 | `artifact-kind.ts` 为旧的直接函数调用保留静态 fallback，运行时已优先使用 Adapter metadata | `packages/ai-jue/src/artifact-kind.ts` | 迁移所有外部调用后删除静态 fallback，Artifact strategy 完全来自 Adapter |
| 已修复 | Extension-owned Capability 通过命名空间 registry 进入同一 Canonical DSL | `packages/ai-jue-core/src/capability-registry.ts`, `packages/ai-jue/src/capability-source/index.ts` | 解析、schema、合并、映射和 lock identity 使用同一个 registry snapshot |
| 已修复 | OpenClaw `compatible-bundle` 通过 target-private `tools.openclaw.bundleAdapter` 选择 Extension；旧 `bundleFormat` 在通用规范化阶段迁移为显式 provider | `packages/ai-jue-adapter-openclaw/src/write.ts`, `packages/ai-jue/src/normalize.ts` | Adapter 只消费显式 strategy |
| 已修复 | apply 与 inspect 支持 `package#adapterId` 选择多 Adapter Extension | `packages/ai-jue/src/extension-loader.ts`, `packages/ai-jue/src/commands/apply.ts`, `packages/ai-jue/src/commands/inspect.ts` | 多 Adapter Extension 按 identity 选择，诊断与 apply 使用同一 Adapter |
| 已修复 | apply discovery 先读包名，仅导入显式选择或受信配置中的 Adapter | `packages/ai-jue/src/adapter-discovery.ts`, `packages/ai-jue/src/commands/apply.ts` | 未选择包不执行；本地路径保持声明身份；footprint 安装快照与 metadata 同步 |
| P2 | 自举目前主要依赖 `jue-preset-internal` 生成资产，CLI 与文档仍保留目标专用路径 | `packages/jue-preset-internal`, `packages/ai-jue/src` | 内部规则、命令、测试合同和 Extension metadata 使用公开扩展机制 |
| P2 | README 与 Architecture 已描述通用适配，但实现状态未在入口处提示上述边界 | `README.md`, `packages/docs/developer/implementation-status.md` | 愿景、目标合同、当前事实和阻塞项分层呈现 |

## 5. 评审门禁

任何扩展合并前必须证明：

- Core 与 CLI 没有新增目标专用分支；
- Extension 可以独立安装、加载、校验和回滚；
- Adapter metadata 是目标选择和 Artifact 选择的唯一事实源；
- 新 Capability 不要求所有既有 Adapter 重复声明相同字段；
- 聚合 Artifact 不导入另一个具体 Agent 的 Adapter 包；
- 自举资产可以通过同一套 Preset、Canonical DSL、Extension 和 Adapter 重新生成；
- 所有未实现能力和未确认状态在文档与 CLI 输出中保持一致。
