# Extension API Reference

Extension 的默认导出使用 `defineExtension()` 返回 Adapter：

```ts
export default defineExtension({
  adapters: [openclawAdapter]
});
```

默认导出是 Extension 唯一运行时入口。包入口保持单一默认导出，`read`、`write`、
`confirm` 和能力元数据均属于返回的 Adapter 对象。一个 Extension 可以包含多个
Adapter，用户按 Adapter identity 选择目标，Core 对每个 Adapter 分别解析目标上下文、
Artifact 差异和确认。

多 Adapter 包在 `apply` 中通过 `package#adapterId` 或 Adapter 元数据别名选取目标。单 Adapter 包可以直接使用包名。在 `inspect --extension <package>` 中用 `--adapter <id>` 选择诊断和夹具检查的目标。可填写 Adapter ID、配置键或别名，名称须在该包中唯一。

例如，团队把两个 Adapter 和共用的 `team/badge` 能力放在 `team-provider` 包中。在 `jue.config.js` 里用 `extensions: ["team-provider"]` 信任这个包，运行 `jue apply --adapter team-provider#one --adapter team-provider#two --dry-run` 分别核对两个目标。把示例包名和 ID 换成实际值。

`extensions` 按包授权，`#adapterId` 用于选择目标。同一安装目录的多个选择共用一次能力注册。来自不同目录的同名类型仍会冲突，即使包名和版本相同。请核对各自来源，再保留一个提供方。

入口模块在导入阶段不得读写文件、联网、执行进程或修改全局状态。npm
`peerDependencies` 声明消费者兼容的 `ai-jue-core` 版本，`devDependencies`
以相同的有界版本提供本地构建依赖，`exports` 声明入口。Adapter 不把
`ai-jue-core` 放入运行时 `dependencies`，避免安装第二份 Core。

Host 按 Node 的 project-local-first 顺序解析 Extension，并在导入入口前校验
包名、版本、解析路径和 `ai-jue-core` peer range。缺失、非法或与 Host Core
不兼容的 range 均 fail closed；Host 不回退到另一份 Adapter，也不自动改写依赖。
`apply`、`inspect --extension <package> --fixtures <dir>` 与 `inspect --diagnostics` 使用同一解析结果。

## `defineExtension`

```ts
interface ExtensionDefinition {
  adapters: Adapter[];
  capabilities?: readonly CapabilityRegistration[];
}

interface CapabilityRegistration<T = unknown> {
  type: `${string}/${string}`;
  version: string;
  schema: { parse(value: unknown): T };
  load(context: CapabilityLoadContext): Promise<T>;
  merge(left: T | undefined, right: T): T;
}

interface CapabilityLoadContext {
  name: string;
  ref: CapabilityRef;
  sourceDir: string;
}

declare function defineExtension(
  definition: ExtensionDefinition
): ExtensionDefinition;
```

Extension 自身的名称、版本、入口和兼容版本直接取 npm `package.json`，不重复。
`capabilities` 注册 namespaced Capability 的 schema、loader 和 merge。只提供
Capability 的 Extension 可以使用空的 `adapters` 数组；没有 Adapter 和 Capability
的定义直接失败。`adapter.id` 在进程内必须唯一；冲突直接失败。

Workflow 提供方可以注册 `workflow/<name>` 这样的 namespaced Capability，让 Preset
通过 `ai.capabilities` 组合调度描述。Core 只负责 schema 校验、递归合并和
`CanonicalDocument.extensions` 保存，不执行调度。未在 Adapter `capabilities` 或
版本绑定 conversion 中声明的值会在写入规划前按 `unsupported` 阻塞。见
[RFC-0011](../developer/rfcs/0011-workflow-capability-boundary.md)。

替换某个目标的实现时，在 `extensions` 中只保留一个提供该 ID 的包，或显式排列提供方：
后者胜出，Host 报告双方来源。项目配置执行 `jue apply --adapter <id>` 时，先从选定
的 Adapter 匹配 ID，再尝试按约定解析包名。显式选择被覆盖或未获准的包时，在目标写入前
失败；歧义别名与同包重复 ID 直接报错。独立打包消费者冒烟测试同时安装官方 Codex 包与
提供相同 ID 的第三方包，核对选定提供方的独有 Artifact、反转声明顺序、拒绝被覆盖的
提供方与显式空授权列表，并验证从隔离安装中移除官方包后替代实现仍可工作。

执行 `jue apply --from <source> --adapter <target>` 时，若设置了 `extensions`，请同时声明来源包和目标包。来源可按 ID、别名或 `package#adapterId` 选择。Jue 从配置目录解析包，从工作区读取原生文件。来源 `read()` 返回的命名空间能力值经已注册的 Schema 校验后交给目标。来源未获准、能力未注册或值无效时，转换在写入前停止。

## `Adapter`

`metadata.skillRoots` 声明项目和用户技能的相对路径。目录按类别再分一层时设置 `categorized`。项目直接使用根 `AGENTS.md` 时设置 `readsProjectInstructions`，宿主将用户原文保留在管理区外。

```ts
interface Adapter {
  id: string;
  capabilities: CapabilitySupport;
  metadata?: AdapterMetadata;
  supportedScopes?: readonly ("project" | "user")[];

  read(context: ReadContext): Promise<CanonicalDocument>;
  write(
    canonical: CanonicalDocument,
    context: WriteContext
  ): Promise<ArtifactChange[]>;
  confirm(
    results: ArtifactResult[],
    context: ConfirmContext
  ): Promise<Confirmation>;
}

interface AdapterMetadata {
  aliases?: readonly string[];
  configKey?: string;
  artifacts: readonly { id: string; aliases?: readonly string[] }[];
  defaultArtifact: string;
  discovery?: readonly string[];
  readsProjectInstructions?: boolean;
  skillRoots?: Partial<Record<"project" | "user", string>> & { categorized?: boolean };
}

interface ArtifactTargetContext {
  artifactRoot: string;
  scope: "project" | "user";
  artifactKind?: string;
}

interface ReadContext extends ArtifactTargetContext {
  tools?: Record<string, Record<string, unknown>>;
}

interface WriteContext extends ArtifactTargetContext {
  toolsConfig?: Record<string, unknown>;
  artifactWriter?: (
    canonical: CanonicalDocument,
    context: WriteContext
  ) => Promise<ArtifactChange[]>;
  pluginManifest?: {
    name: string;
    version: string;
    description?: string;
    author?: { name: string; email?: string; url?: string };
    variables?: Record<string, unknown>;
  };
}

interface ConfirmContext extends ArtifactTargetContext {}
```

| 成员 | 约束 |
| --- | --- |
| `capabilities` | 明确支持、降级和不支持的 Canonical Capability |
| `supportedScopes` | 可安全映射的 apply 根；缺省为 `["project"]`，支持额外根时才声明 |
| `read` | 只读；Agent 原生配置转换为 Canonical DSL |
| `write` | 不直接写入；根据 Canonical DSL 和现状返回精确 Artifact 差异 |
| `confirm` | 通过目标 Agent 的解析器、CLI 或真实读取路径确认结果 |

`ArtifactTargetContext` 是 Core 解析、校验后传给 Adapter 的唯一目标环境。
`read`、`write` 与 `confirm` 接收相同的必填 `scope` 和 `artifactRoot`；Adapter
不得重新缺省 scope 或维护第二个根字段。`read` 的显式 `artifactKind` 优先于 Adapter
自动检测，非法值在读取前失败。`ReadContext.tools` 是调用方持有的目标私有输出容器：
Adapter 将无法进入 Canonical 的目标私有读结果合并到 `tools.<target>`，不得写回
`CanonicalDocument`；调用方未提供 `tools` 时，正常读取不受影响。`toolsConfig` 与
`pluginManifest` 保持 target-private，只用于当前 Artifact 转换。`artifactWriter` 是
Host 注入的通用组合回调，允许聚合 Artifact 复用另一个 Adapter 的 writer，不允许
Adapter 自行导入具体 Agent 包。

Core 校验并执行经过批准的 `ArtifactChange`。Extension 不获得通用写文件、安装、
联网或启动进程的执行回调；需要副作用的 Artifact 必须通过 Core 支持的 kind 和
授权策略表达。

`write` 必须保留同一目标中未由 Jue 管理的合法字段。`read(write(Canonical))` 对
声明支持的语义必须往返一致。跨 Agent 时不得携带目标私有字段。

Core 是 scope 缺省和授权的唯一所有者。新增 scope 只修改 Core 的公共类型、校验
和明确支持该 scope 的 Adapter；project-only Adapter 保持省略
`supportedScopes`，但 Adapter 方法仍接收 Core 已解析的 `scope: "project"`。

## `ArtifactChange`

```ts
interface ArtifactChange {
  target: string;
  kind: "create" | "update" | "delete";
  ownership: "full" | "managed-block" | "merged-keys";
  scope: "project" | "local" | "user";
  path: string;
  beforeHash: string | null;
  afterHash: string | null;
  content?: string | { content: string; encoding: "utf8" | "base64" };
  ownedKeys?: readonly string[];
  risk: "low" | "medium" | "high";
  requiresApproval: boolean;
  atomicState: "planned" | "applied" | "rolled-back" | "failed";
}
```

目标扩展合同要求 Adapter 提供一份自描述 metadata，覆盖 Agent identity、别名、
Artifact kind、默认 Artifact 和发现线索；Capability mapping 由 `capabilities`，
确认路径由 `confirm` 提供。当前 TypeScript `Adapter` 将 metadata 作为可选迁移字段，
已加载的内置 Adapter 均提供它。省略 metadata 时，Host 只保留通用 `project` 默认值，且仅接受
`project` 与 `auto`；目标专用默认值和别名必须通过 metadata 声明。CLI 与 Core 使用
同一份 metadata；缺失官方包的 footprint 安装快照由内置 metadata 生成并校验。

`ownership` 记录 Adapter 对该路径拥有多少控制权：`full` 表示 Jue 拥有整个文件
（可安全整体覆盖）；`managed-block` 表示只拥有 `AI-JUE:START/END` 之间的区块，
文件其余部分是用户内容；`merged-keys` 表示 Jue 拥有 JSON/YAML 文档中的特定顶层键，
必须通过 `ownedKeys` 声明，缺少时 Core 阻塞。whole-file 深合并由 mapping 将传入内容的
顶层键列为 `ownedKeys`。`atomicState` 记录 Core 执行该项变更时所处的生命周期阶段；一批
`ArtifactChange` 要么全部到达 `applied`，要么在任意一项失败时整体回退到
`rolled-back`，不产生部分写入。`kind` 为 `create` 时 `beforeHash` 必须为
`null`；为 `delete` 时 `afterHash` 必须为 `null`；为 `update` 时两者都必须存在。
`content` 是 Core 实际写入的字节：`kind` 为 `create`/`update` 时必须存在且其
哈希必须等于 `afterHash`；为 `delete` 时必须省略。`path` 必须是安全的项目
相对于当前 `artifactRoot` 的安全路径。

## 结果和错误

```ts
interface ArtifactResult {
  change: ArtifactChange;
  applied: boolean;
}

interface Confirmation {
  target: string;
  status: "confirmed" | "unconfirmed" | "failed";
  evidence?: string;
}
```

`Confirmation` 必须区分 `confirmed`、`unconfirmed` 和 `failed`；缺少确认方式
不得返回 `confirmed`，`status` 为 `confirmed` 时必须附带脱敏的 `evidence`。

Extension 抛出的错误必须包含稳定 `code`、阶段、Adapter ID、可执行
`remediation` 和脱敏 details。禁止吞错或只写日志。

每个 Extension 包（包括本地目录）必须声明非空包名与合法的具体语义版本。身份缺失或格式错误时，在执行任何所选 Extension 入口前拒绝；目录名和占位版本不能作为登记身份。

Extension 的入口必须是该声明包内的真实文件。拒绝越过包根目录的入口（含符号链接）及目录入口；在执行任何所选 Extension 入口前完成此校验。此校验不代表整个依赖图的隔离或安装包完整性验证。

裸 npm 包名只按 Node 的包解析顺序定位已安装的 Extension，不从同名项目目录隐式加载。解析得到的 manifest 包名必须与所选 npm 包名一致；本地目录须使用显式相对路径（例如 ./vendor/extension）或绝对路径。名称不一致在执行入口前拒绝。

可复现的外部消费者验收：先构建 CLI 和 Core，在仓库根目录运行
`node scripts/smoke-packed-extension.js`。该按需冒烟测试在隔离项目内全新安装
Host 与 Extension 归档，使用公开 npm Registry 获取依赖。验证两个原生文件转换方向、
已提交 package-lock 经 `npm ci --offline` 重放，以及实际安装的 Extension 版本
不匹配时拒绝且目标不变。这是文件级证据，不代表真实 Agent 确认或任意安装包字节完整性验证。

### 转换版本选择

贡献转换仅匹配选定 Adapter 的实际包名、具体包版本、Adapter ID、作用域和 Artifact；同一 Capability 可为不同 Adapter 包版本提供独立实现，未知版本不得推断兼容。Capability registration 版本必须精确一致。绑定后，本轮使用登记时选定的身份和读写处理函数引用；后续更改原始声明不得替换它们。这不冻结扩展函数内部状态，也不代表已经探测目标 Agent 的版本。
