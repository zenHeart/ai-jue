# Adapter 标准

Adapter 是 Extension 内针对一个 Agent 的完整转换单元。该标准只细化 Adapter 的
行为，不引入新的架构概念。

## 输入与输出

```text
Agent 原生配置 ←→ Adapter ←→ Canonical DSL
                       ↓
                    Artifact
```

Adapter 必须声明：

- 唯一 `id`；
- 支持、降级和不支持的 Capability；
- 可读取的 Agent 原生位置；
- 会生成的 Artifact kind、scope 和所有权边界；
- 写入所需的权限；
- 用于确认结果的目标原生路径。

## Extension 入口与能力缺省

Extension 默认导出是 Adapter 清单、方法和能力元数据的唯一运行时事实源。Core
校验默认导出后把 Adapter 对象交给 apply；包入口保持单一默认导出。

适用于所有 Adapter 的基线由 Core 定义，Adapter 只声明目标原生能力与基线差异。
`supportedScopes` 缺省为 project-only；只有拥有真实用户级原生路径和验证证据的
Adapter 声明 `user`。因此增加新 scope 只改变 Core 合同和实际支持它的 Adapter，
不会要求其余包复制相同元数据。

用户级读写以用户主目录为根，固定使用目标的原生布局。仅在项目范围内根据目录标记
自动识别插件。直接调用 Adapter 时，在读取文件、规划写入或委托其他 writer 前，
先校验显式指定的 `artifactKind` 与 `scope` 是否匹配。

## 运行时版本协商与目标绑定（#44 目标合同）

同一受信 Extension 协议适用于官方与第三方。Core 统一编排探测与策略选择，
Adapter 提供目标版本、可用能力、原生发现证据和兼容策略；Core 不维护 Agent
版本表或专属分支。独立管理 Core/Extension API 版本、扩展包版本、Canonical
Schema 版本和目标运行时版本，不能用其中一种替代另一种。

- 依据真实探测选择已验证的版本策略。未知或不兼容版本不得自动视为支持；
  离线显式目标版本允许规划，但必须标记未探测，不能据此声称原生确认。
- 每次规划绑定受信包身份与版本、Adapter ID、目标根、scope、artifactKind、
  所选策略和运行时证据。外部转换贡献也必须遵守同一绑定。调用方修改上下文
  不得改变已绑定目标；异步执行使用独立目标快照，保留调用方私有读取输出容器。
- 预览、执行与确认必须使用同一目标和策略；根、作用域、产物种类、策略或运行时
  证据发生漂移时，拒绝旧计划与旧确认，重新探测、预览和授权。绑定本身不授予
  写入、接管、删除、联网或执行权限。
- 用户显式排序的同名 Adapter/Skill 组合按后声明覆盖前声明，真实 CLI 在 stderr
  告警冲突名称及双方来源，无冲突不告警，stdout 保持机器可读。此规则仅适用
  于显式组合，不取消 Extension 内重复身份校验、转换贡献冲突拒绝、原生发现
  碰撞和 Artifact 所有权保护（见 RFC-0006、RFC-0010）。
  递归 Preset 冲突告警应包含各方的声明链。显式 Skill 引用在 Preset 之后
  以完整 bundle 覆盖同名资产，告警双方声明身份，不暴露来源 URL 或原生路径。
  自身资产叠加仍标记组合层，不将整份资产误归属到单一叶。
  声明链仅为诊断，不是写入或删除授权，也不是逐字段来源证明。

验收：同一第三方 fixture 与官方 Adapter 复用合同；覆盖两个已核验版本、未知
版本、离线目标、作用域与产物切换；逐一修改绑定字段并验证 read/write/confirm
在回调前拒绝；用异步屏障验证操作中变更不改变目标；旧确认不得跨目标或策略重放，
失败路径零目标写入。显式组合两种顺序、零冲突及 stderr/stdout 分离均须经过真实
CLI 回归，包含嵌套 Preset 声明链、无目标写入的预览及诊断不泄露本机路径。记录实际原生确认与文件验证的区别。这些是 #44 待验收要求，并非当前
实现已完成的声明。

## 三个必要行为

| 方法 | 作用 | 是否允许副作用 |
| --- | --- | --- |
| `read` | Agent 原生配置 → Canonical DSL | 否 |
| `write` | Canonical DSL → Artifact 差异 | 否 |
| `confirm` | 通过目标原生路径确认结果 | 只读 |

方法名是 Extension API，不是额外的用户概念或 CLI 命令。
Artifact 差异由 Core 统一执行。第三方 Adapter 不获得绕过批准范围自行写入、
联网、安装或启动进程的接口。

## 转换保证

对声明支持的语义：

```text
normalize(read(write(Canonical))) = normalize(Canonical)
```

对目标原生 fixture：

```text
normalize(read(write(read(Native)))) = normalize(read(Native))
```

- 同一输入必须产生稳定排序和稳定内容。
- 第二次应用不得产生变化。
- 同一目标中未托管的合法字段必须保留。
- 目标私有字段不得迁移到另一 Agent。
- `unsupported` 能力在写入前阻塞；`degraded` 能力输出结构化告警并继续部分转换。

## Artifact 写入

每项差异包含精确路径、操作、前后 hash、风险和授权。Core 只能修改该 Artifact
所有权记录允许的区域；遇到用户修改或其他 Adapter 所有权时默认阻塞。删除、
联网、安装依赖、执行进程和用户级写入必须单独展示并授权。

## Workflow Capability 边界

Workflow 调度描述通过现有 Extension-owned Capability Registry 接入。Workflow Extension
负责 namespaced Capability 的 schema、loader 和 merge，Preset 通过 `ai.capabilities`
组合它们。Core 只校验、合并并保存 `CanonicalDocument.extensions`，不实现队列、定时器、
设备路由或业务状态。

Adapter 未明确声明某个 namespaced Capability 时，Core 在规划前按 `unsupported` 处理，
避免业务调度值被静默写入目标 Artifact。只有 Adapter 能力声明或版本绑定 conversion
可以接收该值。Workflow 执行证据仍由外部 Workflow 运行时提供，Adapter `confirm()` 只
确认目标原生读取或解析结果。详细决策见 [RFC-0011](../developer/rfcs/0011-workflow-capability-boundary.md)。

## 确认

优先使用目标官方解析器或 CLI，其次使用目标真实读取路径。仅检查文件存在不能
证明 Agent 已识别 Artifact。无法确认时返回 `unconfirmed`，不得报告成功。

## 最低测试

每个 Adapter 先从当前官方文档、CLI/schema 与只读探测形成能力清单，再构造中性、
离线、确定性的最小全量 fixture。最低测试包含：

1. 每类已核验 Capability 和聚合 Artifact kind 的映射 fixture；
2. 原生配置 → Canonical DSL 的读取测试；
3. Canonical DSL → Artifact 的快照或结构测试；
4. 支持语义的往返测试；
5. 二次应用零差异测试；
6. 未托管字段保留与所有权冲突测试；
7. 目标原生确认的成功、失败和不可用测试；
8. 凭据和个人信息不进入日志、Canonical DSL 或 fixture 的测试。

Agent 提供 headless 模式时必须增加真实读取或执行验证；没有 headless 时，使用
官方 parser、validate、list、inspect、doctor 或真实发现路径，并结合原生 fixture
往返等价。文件存在或快照通过不等于目标可用。

## 推荐实现模式（开发资产，非架构概念）

多个 Agent 的 Capability 原生形态经常落入几类可复用形状：按名称平铺的
Markdown 文件、每项一个目录（主文件 + 附件）、单文件 managed-block 共存、
按托管键替换/删除的 JSON 文件；未声明键时对 whole-file 深合并。
`packages/ai-jue-core/src/capability-mapping.ts`
提供这四类形状的声明式工厂与通用 `read`/`write` 组合函数，供 Adapter 实现
按 Capability 声明而非逐个手写解析/序列化逻辑复用；同一 Capability 的
读写从同一份声明派生，天然互逆，而不是靠约定维持一致。这是 Adapter 内部的
实现工具，不是第七个架构概念。用法与判断"何时该手写、何时用工厂"的准则见
`packages/jue-preset-internal/skills/adapter-creator/`。

## Artifact 粒度取舍

一个 Adapter 可以为同一 Agent 产生多种 Artifact kind（例如 Claude Code 的
project-native 配置与 Plugin）；`artifactKind` 这类选择器是 Adapter 内部
参数，不进入 Canonical，也不提升为公共概念。是否新增一种 Artifact kind，
只由下游 Gate 的验收标准决定，不是"这个 Agent 生态里存在什么就都做"：

- Plugin 是 JUE-109/110 明确要求的原生验证对象（`claude plugin validate`
  必须通过），因此 Plugin manifest 生成属于当前问题域，必须实现。
- Marketplace／聚合索引这类"更粗粒度的 Artifact 之上再打包"的形态，只有当
  某个 Gate 明确要求（例如 R5 ai-assets 需要把多个 Preset 作为一个可分发
  单元发布）时才实现；在没有对应验收标准前实现它是投机性扩展，即使目标
  Agent 官方支持该概念。
- 组合关系已经封闭在 Preset（Capability 组合）与 Artifact（同一 Preset 的
  不同产物形态）两层；"多个 Artifact 再组合成一个更大的 Artifact"仍然是
  Artifact 层的表达（用现有概念可以描述），不需要新增概念，但需要新增实现
  只在有真实验收标准时才做。
- 判断标准：新增的 Artifact kind 或字段，能不能直接对应到 Delivery Plan
  某个任务的完成证据？不能，就先不做。

用 `npm run generate:matrix` 从已组装的 Adapter 声明和项目输出契约刷新双语[支持矩阵](../agents/index.md#matrix)。客户端真实加载需单独验证。
