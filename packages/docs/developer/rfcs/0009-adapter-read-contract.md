# RFC-0009：Adapter Read 合同：显式 Artifact 与目标私有输出

> 状态：Implemented
> 关联：[Extension API](../../reference/extension-api.md)

## 背景

`read`、`write` 与 `confirm` 接收同一组 Artifact 目标环境，但各 Adapter 过去自行
决定 project、Plugin、workspace 或 bundle 的读取布局。目录同时存在多个布局标记时，
自动检测可能选择错误表面；目标私有读结果也有两种去向：进入调用方输出容器，或临时
挂到随后会被 Canonical 投影丢弃的对象上。

本 RFC 为 Adapter 读取建立统一合同：显式 Artifact 选择优先，目标私有数据通过调用方
持有的输出容器返回，Canonical 文档保持封闭。

## 目标

1. 让显式 `artifactKind` 成为读取布局的唯一权威选择。
2. 在调用方省略 `artifactKind` 时保留现有自动检测与默认行为。
3. 让无法进入 Canonical 的目标私有读结果可被调用方完整取回。
4. 让内置 Adapter 与 Extension fixture 调用方复用同一组合同原语。

## 非目标

- 新增 Capability、Artifact 类型或配置字段。
- 改变 `write` 与 `confirm` 的上下文合同。
- 取消 Adapter 对原生布局的自动检测。
- 把目标私有配置写入 Canonical DSL。

## 候选方案

1. **保留各 Adapter 自有检测与临时 `canonical.tools`**：实现分散，矛盾标记和目标
   私有数据丢失继续存在，拒绝。
2. **要求调用方始终显式传 `artifactKind`**：语义明确，但破坏现有自动发现调用方，
   拒绝。
3. **共享 Artifact 解析原语与调用方输出容器**：显式值优先，省略时检测，目标私有
   数据走 `ReadContext.tools`，接受。

## 决策

Core 提供两个共享原语：

```ts
resolveReadArtifactKind(requested, allowed, detect, fallback)
mergeReadToolValues(context, target, values)
```

`resolveReadArtifactKind` 的规则如下：

1. 显式 `artifactKind` 存在时直接返回，不运行检测。
2. 显式值不在 Adapter 支持集合内时，在读取前失败。
3. 省略显式值时先运行 Adapter 检测，再使用 Adapter 默认值。

`ReadContext.tools` 是调用方持有的目标私有输出容器。Adapter 将原生读取结果合并到
`tools.<target>`，保留同一目标已有的兄弟键和其他目标的数据。调用方省略 `tools` 时，
读取正常执行，Adapter 不自行创建输出容器。返回的 `CanonicalDocument` 不包含
`tools`。

## 详细合同

```ts
interface ArtifactTargetContext {
  artifactRoot: string;
  scope: "project" | "user";
  artifactKind?: string;
}

interface ReadContext extends ArtifactTargetContext {
  tools?: Record<string, Record<string, unknown>>;
}
```

内置 Adapter 的应用规则：

- Claude Code 接受 `project` 与 `plugin`；project scope 的无标记目录继续按 Plugin
  读取，user scope 只接受 project 读取。
- Codex 接受 `project` 与 `plugin`，显式选择优先于目录标记。
- Cursor 接受 `project` 与 `plugin`；project 私有设置写入 `tools.cursor`。
- Hermes 接受 `workspace`、`skill-plugin` 与 `plugin` 别名；workspace 读取
  `tools.hermes.cron`，skill-plugin 只读取扁平 Skills 及其附属文件。
- OpenClaw 接受 `workspace`、`compatible-bundle` 与既有 Plugin/Bundle 别名；当前
  读取合同只支持 workspace，其他选择明确失败。

`jue extension validate --fixtures` 为每个 fixture 创建独立输出容器，并在成功结果中
返回非空的目标私有数据。

## 安全

- 非法显式 Artifact 在文件读取前失败，避免把目录误读为另一种原生布局。
- 目标私有数据不进入 Canonical，因此不会跨 Agent 传播。
- 输出容器由调用方所有；Adapter 只合并当前目标的数据，不替换其他目标或已有兄弟键。
- OpenClaw compatible-bundle 读取明确失败；Hermes skill-plugin 只读取扁平
  Skills 与附属文件，不读取 workspace 专有数据。

## 兼容与迁移

- 省略 `artifactKind` 的调用方继续使用原有检测与默认值。
- 省略 `tools` 的调用方继续获得 Canonical 读取结果。
- Claude Code 无标记 project 目录的 Plugin 回退保持不变。
- Cursor 私有设置此前无法通过封闭的 Canonical 结果返回；现在由调用方按需提供
  `tools.cursor` 取回。
- Hermes 与 OpenClaw 对不支持读取的 Artifact 从可能误读改为明确失败。

## 验收标准

- 五个内置 Adapter 均有显式 Artifact 优先与非法值失败回归。
- Claude Code 保留无标记 Plugin 回退，并拒绝 user scope Plugin 读取。
- Cursor 私有设置进入调用方输出容器，且不出现在 Canonical。
- Hermes skill-plugin 读取扁平 Skills 与附属文件，不读取 workspace cron。
- OpenClaw compatible-bundle 读取明确失败，workspace 显式选择优先。
- Extension fixture 的每个输出容器相互隔离，非空私有结果可被调用方取得。
- `npm test`、`npm run build`、`npm run check-consistency` 与 docs build 通过。

## 未决问题

无。后续合同变化通过新的 RFC 记录。
