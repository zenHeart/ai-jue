# RFC-0008：Extension-owned Capability Registry

> 状态：Implemented
> 关联：[可扩展性与自举原则](../../architecture/extensibility.md)

## 背景

当前 Canonical DSL、`CapabilityRef`、配置 schema 和 Capability source loader 都
固定了六类内置 Capability。Extension 可以注册 Adapter，但无法用同一条解析、合并、
锁定和往返链路提供新的命名空间 Capability。直接放宽 `type` 字符串会让引用通过
校验，却没有 schema、loader、merge 或 Adapter mapping，形成不可验证的第二条路径。

本 RFC 定义 Extension-owned Capability 的最小注册合同。它保留单一 Canonical DSL，
不引入 Graph、Model、IR 或独立 Extension manifest。

## 目标

1. 允许 Extension 注册带命名空间的 Capability 类型。
2. 让 source resolution、schema validation、merge、lock 和 Adapter read/write 使用
   同一条 Canonical DSL 管线。
3. 对未知类型、重复注册、缺少实现和不兼容版本 fail closed。
4. 让注册 Capability 的 schema、loader、merge 和 mapping 能通过往返测试验证。
5. 保持六类内置 Capability 的现有配置和行为兼容。

## 非目标

- 新增第七个稳定架构概念。
- 为 Extension 创建独立 manifest、Graph、Model 或 IR。
- 让 Capability loader 获得通用文件写入、联网、安装或进程执行权限。
- 让 target-private 字段进入 Canonical DSL。
- 在本 RFC 中实现目标 Agent metadata 或多 Adapter apply 选择。

## 候选方案

### 方案一：继续扩展六类内置 Capability

每增加一种能力就修改 Core 的固定 union、schema 和所有 Adapter。实现简单，但变化
会放大到所有目标，违反 Extension 自主扩展和最小改动原则。

### 方案二：只把 `CapabilityRef.type` 放宽为任意字符串

配置可以写入新类型，但没有统一 schema、loader、merge、lock 和 Canonical 归属。
错误会延迟到 Adapter 或写入阶段，无法提供可靠的 fail-closed 合同。

### 方案三：Extension 注册命名空间 Capability

Extension 提供注册描述和执行方法。Host 在解析配置前装载注册表，Capability source
通过注册表产出同一个 Canonical DSL 的 Extension-owned 区域，Core 负责统一校验、
合并、锁和执行。接受此方案。

## 决策

Extension-owned Capability 使用命名空间类型 ID：

```text
<namespace>/<name>
```

`namespace` 和 `name` 均为小写字母、数字、`.`、`_`、`-` 组成的安全单段。内置
类型继续使用 `rule`、`command`、`skill`、`agent`、`hook`、`mcp`。注册表拒绝
内置 ID、重复完整 ID 和不符合格式的 ID。

Canonical DSL 增加一个 Extension-owned 容器，仍属于同一个 Canonical 文档：

```ts
interface CanonicalDocument {
  context?: Context;
  rules?: Record<string, Rule>;
  commands?: Record<string, Command>;
  skills?: Record<string, Skill>;
  agents?: Record<string, Agent>;
  hooks?: Record<string, Hook>;
  mcp?: { servers?: Record<string, McpServer> };
  extensions?: Record<string, Record<string, unknown>>;
}
```

`extensions[namespace][name]` 是 Capability 数据本身，不是第二种中间表示。注册
Capability 的 schema 负责校验该值，Adapter mapping 负责声明如何将它转换为目标
Artifact。没有对应注册时，Host 在 Canonical 解析前拒绝输入。

Extension 注册合同的最小形状如下：

```ts
interface CapabilityRegistration<T = unknown> {
  type: `${string}/${string}`;
  version: string;
  schema: { parse(value: unknown): T };
  load(context: CapabilityLoadContext): Promise<T>;
  merge(left: T | undefined, right: T): T;
}

interface ExtensionDefinition {
  adapters: Adapter[];
  capabilities?: CapabilityRegistration[];
}
```

只提供 Capability 的 Extension 可以使用空的 `adapters` 数组，Host 仍按同一注册表
流程加载它。

`load()` 只处理 Host 已经解析并校验的 source directory。注册 Capability 通过
`extensions` 容器进入 Canonical，Preset、项目配置和 Adapter 都使用相同的数据。
`merge()` 只负责该 Capability 的语义合并，跨 Capability 的优先级仍由现有配置合并
规则负责。

Host 在加载 `userConfig.extensions`、Preset 依赖和 Capability refs 后建立一个只读
注册表，再把注册表传入 `loadCapabilityRefs` 与 Canonical validator。注册表不能在
解析中途改变。所有方法缺失、类型不一致、schema 解析失败或 loader 返回未注册值
都在写入前失败。

## Lock identity

Capability lock 必须同时包含：

- 完整 Capability type ID；
- source、ref、path 的 locator hash；
- source 内容 hash；
- 注册 Extension 的 npm package name、版本和 Capability registration version/hash。

Extension、schema、loader 或 merge 语义变化必须改变 registration identity，从而让
旧 lock 在 `--frozen` 下 fail closed。六类内置 Capability 继续读取现有 lock 项，迁移
到新 lock version 时保持其 locator 和 content hash 语义。

## 安全

- Extension 入口继续使用现有 guarded loading，导入阶段禁止写文件、联网、子进程和
  `process.exit`。
- `load()` 不接受任意 filesystem root、网络 client 或 process callback。Host 传入
  已解析且位于授权 source root 的只读上下文。
- namespace、name、source path、lock identity 和错误信息都拒绝控制字符、路径穿越
  和凭据内容。
- 未注册类型、重复注册、注册包版本不兼容和缺少 schema/loader/merge 都在
  `ArtifactChange` 生成前失败。
- Extension-owned Capability 的目标私有字段仍通过 `tools.<target>` 传递，不写入
  `extensions` Canonical 容器。

## 分阶段实现

### Phase 1：Core contract

1. 在 `ai-jue-core` 定义 namespaced type、registration、registry 和 Canonical
   Extension container。
2. 保持六类内置字段和现有 `CapabilityRef` 行为不变。
3. 增加 registry-aware Canonical validation，未知 namespace fail closed。

### Phase 2：Host resolution

1. Host 解析 `extensions` 后 guarded-load Extension definition。
2. 将只读 registry 传入 Preset、project Capability source 和最终 Canonical merge。
3. lock version 增加 registration identity，并保留内置 lock 迁移。

### Phase 3：Adapter mapping

1. 为一个中性 Extension Capability 添加两个不同 Artifact mapping fixture。
2. Adapter 只声明支持级别和 mapping，不修改 Core 的目标分支。
3. `read()`、`write()` 和 `confirm()` 使用同一 Canonical Extension container。

### Phase 4：Self-hosting adoption

1. `jue-preset-internal` 用一个 namespaced Capability 复用 registry。
2. `jue extension validate --fixtures` 增加 registry schema 和往返校验。
3. 在至少两个真实 Extension 通过后，再考虑把 registry API 标记为稳定合同。

## 兼容与迁移

- 六类内置 Capability 的用户配置无需修改。
- 未命名空间的未知 type 继续失败，避免把无实现的输入当作成功。
- 新 lock version 只在 Extension-owned Capability 出现时启用，旧 lock 可由 Host
  按内置类型规则读取。
- 现有 Adapter 不需要声明新的公共字段。没有 mapping 的 Adapter 返回已有的
  `unsupported` 或 `degraded` 状态。
- 迁移期间不提供隐式字符串别名、双写或旁路解析器。

## 验收标准

- 未注册、重复注册、非法 namespace 和缺少实现的 Capability 均在写入前失败。
- 一个 Extension-owned Capability 能从 file/npm source 解析、校验、合并并写入 lock。
- schema、loader、merge 版本变化会使 frozen lock 失败。
- 中性 fixture 通过 `read(write(Canonical))` 和 `write(read(native))` 往返合同。
- 同一目标的未托管字段保留，目标私有字段不进入 Canonical。
- `jue apply --dry-run`、`--check` 和失败回滚继续复用现有 Core executor。
- `npm test`、`npm run build`、docs build 和 docs-contract 全部通过。

## 未决问题

1. namespace 是否直接绑定 npm package name，还是使用 Host 派生的稳定 owner ID。
2. schema 是否继续使用 Zod，或定义不绑定实现库的最小 `parse` 接口。
3. Extension-owned Capability 是否需要独立的 native confirmation metadata。
