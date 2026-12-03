# 跨 Agent 迁移

本页适合已有 Agent 配置的项目。目标是把可移植内容抽离为 Canonical 来源，再生成
目标 Agent 的原生产物；全过程先预览、后写入。

## 1. 从现有 Agent 抽离

以 Claude Code 为例：

```bash
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue inspect --diagnostics
```

预览会列出来源、`.ai/` 目标、冲突和排除项。凭据、会话、缓存、绝对路径和 Agent
私有状态不得进入可复用资产。无法安全清理的内容排除，并说明原因。

## 2. 适配到新 Agent

安装目标 Adapter，加入配置后预览：

```bash
npm install -D ai-jue-adapter-codex
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

也可以直接从来源 Adapter 读取并转换，无需预先创建配置：

```bash
npx jue apply --from claude --adapter codex --dry-run
npx jue apply --from claude --adapter codex
```

`--from` 不能与 `--frozen` 组合。

## 3. 处理能力差异

不同 Adapter 的支持范围见[Agent 支持画像](../agents/)。预览必须说明每项能力是
可移植、已转换、降级、不支持还是被阻塞。

默认遇到静态 `unsupported` 能力时整次执行失败。确认影响后显式跳过：

```bash
npx jue apply --all --skip-unsupported
```

被跳过的能力名称和数量会打印为结构化告警；其他错误仍失败。也可以用
`targets.<adapter>.onUnsupported: "skip"` 为单个目标设置默认策略。

## 4. 迁移边界

- 公共内容进入 `.ai/`、Preset 或项目配置。
- 目标私有内容保留在 `tools.<target>`，不伪装成通用 Capability。
- 运行时代码、权限和专属配置只保留、降级或阻塞，不能直接跨 Agent 执行。
- 同名冲突在写入前展示，不静默覆盖。

## 5. 完成标准

1. Canonical 校验通过；
2. 预览中的写入与实际结果一致；
3. 没有未解释的降级或丢失；
4. 目标 Agent 能解析生成的 Artifact；
5. 原生读取或确认路径能看到预期能力；
6. 未泄露凭据、个人信息或用户级状态。
