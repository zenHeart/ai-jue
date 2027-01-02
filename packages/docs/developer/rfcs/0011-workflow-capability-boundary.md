# RFC-0011：Workflow Capability 边界

> 状态：Implemented
> 关联：Workflow 调度集成与 Grok Adapter 3.2.8 适配

## 背景

Workflow 需要组合 Preset、Extension 和 Capability，向调度系统提供可复用的任务描述。
调度执行、队列、设备选择和业务状态属于 Workflow 运行时，不应进入 ai-jue Core 的
转换管线。Core 目前已经提供 namespaced Extension Capability 的 registry、schema、loader、
merge 和 Canonical 保存路径，但未明确未声明目标所有权时的失败边界。

## 目标

1. 让 Workflow 描述可以作为受信 Extension 注册的 namespaced Capability，由 Preset 递归组合。
2. 保持 Canonical DSL 是唯一中间表示，Workflow 值只进入 `CanonicalDocument.extensions`。
3. 只有显式声明 Capability 或版本绑定 conversion 的 Adapter 才能接收该值。
4. 继续复用 Artifact ownership、dry-run、check、回滚和 Adapter confirm 合同。
5. 快速适配 Grok Build 的 Jue 3.2.8 Adapter 合同，保持独立包边界。

## 非目标

- 不在 ai-jue Core 中实现调度器、队列、定时器、设备路由或业务状态机。
- 不增加第七类稳定 Canonical Capability。
- 不把 Workflow 描述自动写入任意 Agent Artifact。
- 不把文件 roundtrip 或 `unconfirmed` 结果报告成 Workflow 已执行。

## 候选方案

1. 在 Core 中加入 Workflow 调度器和业务分支。实现直接，但会破坏 Core、Adapter 和
   Workflow 的边界。
2. 把 Workflow 字段加入某个内置 Capability。跨目标语义不完整，也会把调度语义带入
   Canonical 内置模型。
3. 使用现有 Extension-owned Capability Registry。Workflow Extension 自己定义 schema、
   loader 和 merge，Preset 通过 `ai.capabilities` 引用，外部 Workflow 读取 Canonical
   Extension 值并执行。选择此方案。

## 决策

Workflow 以受信 Extension 的 namespaced Capability 接入。一个 Extension 可以注册例如
`workflow/dispatch`，但具体 schema 由提供方定义。Preset 只声明来源、类型、版本和完整性，
不执行其内容。Core 负责加载、校验、合并和锁定值，并将结果放入
`CanonicalDocument.extensions`。

Adapter 的 `capabilities` 没有声明该 namespaced 类型时，Core 在规划前将其视为
`unsupported`，阻止写入。只有 Adapter 明确声明 `supported` 或绑定了匹配版本、作用域和
Artifact 的 conversion，才可接收该值。`--skip-unsupported` 是显式丢弃选择，不能作为
默认降级路径。

Workflow 运行时可以消费 Core 解析后的 Canonical 快照和 Artifact 计划。调度、联网、
进程启动、设备路由和业务状态由 Workflow 自己负责。目标文件确认仍由 Adapter 的
`confirm()` 返回，无法证明原生消费时必须保持 `unconfirmed`。

Grok Adapter 作为独立 `ai-jue-adapter-grok` 包实现。当前 3.2.8 合同只声明项目和用户
`.agents/skills` 共享技能投影，`.grok/skills` 仅为只读盘点根。规则、命令、子 Agent、
Hooks、MCP 和 Workflow Capability 不被 Grok Adapter 私自接管。

## 详细合同

- Preset 通过 `ai.capabilities` 声明 `source`、`type`、`path`、`ref` 和可选 `integrity`。
- Extension 通过 immutable registry 注册 `type`、`version`、`schema.parse`、`load`
  和 `merge`。
- Canonical 只保存 `extensions.<namespace>.<name>`，不保存目标目录、调度器状态、凭据
  或运行结果。
- Adapter 只修改自己拥有的 ArtifactChange 路径，不能因为读取到未知 Extension 值而静默
  写入或删除目标文件。
- `confirm()` 只确认目标原生读取或解析结果，不确认 Workflow 已排队、已执行或已投递。
- 运行时凭据只能使用占位符，不能进入 Preset、Canonical、锁文件、日志或 fixture。

## 安全与兼容

现有六类 Capability、Preset manifest、Extension API 和 Adapter API 保持兼容。未声明
namespaced Capability 的 Adapter 从原先的静默透传改为 fail-closed。需要消费该值的 Adapter
必须补充能力声明或版本绑定 conversion，并通过 roundtrip、ownership、confirm 和二次应用
零差异测试。

Grok 包当前作为仓库内独立候选包维护，未假定 npm 上已经存在同名公开包。发布前必须使用
独立版本和 release record，不能把仓库目录冒充已发布 npm 依赖。

## 验收标准

- Preset 递归组合 Workflow namespaced Capability，并由 registry 校验版本和 schema。
- 未声明 Adapter ownership 时，apply、dry-run 和 check 均在规划前失败且零目标写入。
- 显式 `--skip-unsupported` 才能丢弃未拥有的 Workflow 值，并在报告中保留 unsupported 诊断。
- Grok Adapter 通过 3.2.8 Adapter contract、roundtrip、二次应用零差异、未托管原件保留、
  project/user scope 和 Artifact 边界测试。
- 文档明确区分文件验证、原生确认和 Workflow 执行证据。

## 未决问题

1. 具体 Workflow 提供方的 dispatch schema 由对应 Extension 单独定义，待真实 Workflow
   消费者提供第二个可执行用例后再确定是否需要共享 schema 工具。
2. Grok 受信项目中的原生发现和真实模型调用需要 Grok CLI 环境单独验收。
