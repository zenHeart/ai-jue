# 扩展 Jue

Extension 是新增 Agent、Artifact 形态或可复用 Capability 映射的统一入口。普通用户
安装 npm 包并在配置中引用：

```bash
npm install -D ai-jue-adapter-openclaw
```

```js
export default {
  extensions: ["ai-jue-adapter-openclaw"],
  targets: { openclaw: { artifact: "workspace" } }
};
```

## 实现一个 Adapter

1. 建立普通 npm 包，使用 `exports` 指向入口。
2. 用相同的有界版本在 `peerDependencies` 声明消费者兼容性，并在
   `devDependencies` 建立本地构建依赖；`ai-jue-core` 不进入运行时
   `dependencies`。
3. 实现一个或多个 Adapter 的 `read`、`write`、`confirm`。
4. 通过 Adapter 元数据声明 Agent identity、别名、Artifact kind、默认 Artifact、
   发现线索、Capability 支持级别和确认路径。CLI 与 Core 以这份元数据作为目标选择
   和 Artifact 选择的唯一事实源。
5. Extension 需要新增 Capability 时，为其注册命名空间 schema、来源加载器、合并
   策略和 Adapter mapping，继续经过 Canonical DSL 和 `ArtifactChange` 合同。
6. 默认导出 `defineExtension({ adapters: [...] })`。
7. 添加 Capability 映射、往返、幂等、字段保留、权限和确认测试。
8. 更新该 Agent 的支持画像和实现状态。

```ts
export default defineExtension({
  adapters: [{
    id: "openclaw",
    capabilities: openclawCapabilities,
    read,
    write,
    confirm
  }]
});
```

目标 Agent 的 Plugin/Bundle 由 `write` 返回为 Artifact 差异。
Artifact 差异由 Core 统一授权和执行，Extension 不复制写入、事务或权限逻辑。

安装与信任是两步：先安装 npm 包，再在 `extensions` 中声明。`targets` 只选择
目标与 Artifact，不能代替信任声明。

一个 Extension 可以承载多个 Adapter。聚合 Plugin 或 Bundle 通过 Adapter 声明的
Artifact strategy 组合能力，不通过加载其他具体 Agent 的 Adapter 形成依赖。

ai-jue 自身使用同一机制。`jue-preset-internal` 提供治理规则、命令、测试和文档
资产，项目配置经过 Canonical DSL，再由 Extension 与 Adapter 生成开发 Artifact。
新增目标无需修改 Core 或 CLI 的目标专用表。当前实现差距与完成标准见
[实现状态中的可扩展性审查](../developer/implementation-status.md#可扩展性审查)。

完整合同见 [Adapter 标准](../architecture/adapter-standardization.md)、
[Extension API](../reference/extension-api.md)。
