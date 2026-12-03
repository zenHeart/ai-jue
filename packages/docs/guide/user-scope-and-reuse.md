# 提升到用户空间，跨项目复用

把同一份 Canonical 资产写入各 Agent 的用户原生目录，就能在多个项目中复用。
本页说明来源、目标、scope 和验证方法。

## 1. 确认来源与目标

来源可以是当前项目，也可以是外部资产仓库：

```bash
npx jue apply --config /path/to/asset-repo --all --scope user --dry-run
```

`--config` 接受配置文件或目录。Preset、`.ai/`、Capability 与 lock 从该根解析；
Artifact 写入所选 Agent 的用户根。

只同步一个目标时显式写出 Adapter：

```bash
npx jue apply --adapter claude --adapter codex --scope user --dry-run
```

`--scope user` 优先于 `targets.<adapter>.scope`，默认仍为 `project`。用户空间必须
通过 `--adapter`、`--all` 或 `targets` 明确选择目标，不使用项目 footprint 作为
用户目录授权。

## 2. 查看支持矩阵

| Adapter | 用户空间能力 |
| --- | --- |
| Claude Code | context、Skills、MCP 等已声明能力 |
| Codex | context、Skills、MCP |
| Cursor | Skills、MCP |
| OpenClaw | 默认用户 workspace 的 context、Skills、hooks |
| Hermes | memories、Skills、MCP、cron |

每个 Adapter 只声明已实现的能力子集。目标路径和限制见
[Agent 支持画像](../agents/)。Plugin、compatible-bundle 与 skill-plugin 不能和
user scope 组合。

## 3. 预览并应用

先展示每个目标的创建、更新、保留和跳过项：

```bash
npx jue apply --all --scope user --dry-run
```

确认后正式应用：

```bash
npx jue apply --all --scope user
```

如果某个目标静态声明不支持某项能力，默认失败。确需跳过时添加
`--skip-unsupported`，并向用户说明被跳过的能力名称和数量。

## 4. 验证

```bash
npx jue apply --all --scope user --check
npx jue inspect --diagnostics
```

`--check` 非零时停止，先解释待定变更、漂移、未授权或不支持项。最后让每个目标
Agent 实际读取一个生成后的 Skill 或规则，确认能被发现。

## 与跨设备恢复的区别

- 本页把资产写入当前设备的用户目录，不负责 Git 同步。
- 跨设备来源、lock 与新机恢复见[跨设备同步](./cross-device-sync.md)。
