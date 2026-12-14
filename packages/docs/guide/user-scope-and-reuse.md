# 提升到用户空间，跨项目复用

把同一份 Canonical 资产写入各 Agent 的用户原生目录，就能在多个项目中复用。
本页说明来源、目标、scope 和验证方法。

## 1. 确认来源与目标

来源可以是当前项目，也可以是外部资产仓库：

```bash
npx jue apply --config /path/to/asset-repo --adapter claude --scope user --dry-run
```

`--config` 接受配置文件或目录。Preset、`.ai/`、Capability 与 lock 从该根解析；
Artifact 写入所选 Agent 的用户根。

只同步一个目标时显式写出 Adapter：

```bash
npx jue apply --adapter claude --scope user --dry-run
```

`--scope user` 优先于 `targets.<adapter>.scope`，默认仍为 `project`。用户空间必须
通过 `--adapter`、`--all` 或 `targets` 明确选择目标，不使用项目 footprint 作为
用户目录授权。首次应用建议只选择一个 Adapter，确认路径和能力子集后再扩大范围。

## 2. 查看支持矩阵

| Adapter | 用户空间能力 |
| --- | --- |
| Claude Code | context、Skills、MCP 等已声明能力 |
| Codex | context、Skills、MCP |
| Cursor 兼容布局（`cursor`） | Skills、MCP |
| OpenClaw | 默认用户 workspace 的 context、Skills、hooks |
| Hermes | memories、Skills、MCP、cron |
| Antigravity / Agy | `~/.gemini/config/` · Skills, Rules, Agents, Hooks, MCP |

每个 Adapter 只声明已实现的能力子集。目标路径和限制见
[Agent 支持画像](../agents/)。Plugin、compatible-bundle 与 skill-plugin 不能和
user scope 组合。

## 3. 预览并应用

先展示目标的创建、更新、保留和跳过项：

```bash
npx jue apply --adapter claude --scope user --dry-run
```

确认后正式应用：

```bash
npx jue apply --adapter claude --scope user
```

如果目标静态声明不支持某项能力，默认失败。确需跳过时添加
`--skip-unsupported`，并向用户说明被跳过的能力名称和数量。这个选项只过滤
明确标记为 `unsupported` 的 Canonical 能力，不会绕过 scope、Artifact 类型、
扩展信任或原生确认错误。

Codex、Cursor 兼容布局、OpenClaw 和 Hermes 的用户空间只写入各自声明的能力子集。先运行
对应目标的 dry-run，再决定是否接受降级或跳过：

```bash
npx jue apply --adapter codex --scope user --skip-unsupported --dry-run
npx jue apply --adapter cursor --scope user --skip-unsupported --dry-run
npx jue apply --adapter openclaw --scope user --skip-unsupported --dry-run
npx jue apply --adapter hermes --scope user --skip-unsupported --dry-run
```

## 4. 验证

```bash
npx jue apply --adapter claude --scope user --check
npx jue inspect --diagnostics
```

`--check` 非零时停止，先解释待定变更、漂移、未授权或不支持项。最后让每个目标
Agent 实际读取一个生成后的 Skill 或规则，确认能被发现。

OpenClaw 用户空间写入 `~/.openclaw/workspace/`，Hermes 用户空间写入 `~/.hermes/`。
项目 scope 写入当前项目根目录的 workspace Artifact。`jue init --from claude --scope user --dry-run` 列出用户技能，`--skill <name>` 选择收录项。Codex 使用同一流程。

## 与跨设备恢复的区别

- 本页把资产写入当前设备的用户目录，不负责 Git 同步。
- 跨设备来源、lock 与新机恢复见[跨设备同步](./cross-device-sync.md)。
