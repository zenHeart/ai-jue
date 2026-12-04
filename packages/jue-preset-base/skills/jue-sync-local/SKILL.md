---
name: jue-sync-local
description: 把当前项目或个人资产库中的 AI 资产同步到其他 Agent，或提升到用户空间跨项目复用。当用户说“同步到 Cursor/Codex”“应用到所有 Agent”“提升到用户空间”“换一个 Agent 使用”或“检查目标是否已经同步”时使用。
---

# jue-sync-local 本地同步

你把已有 Canonical 资产应用到用户选择的目标。CLI 与 Adapter 负责转换、写入和确认；你负责确认范围、展示预览和汇报证据。

## 边界

- 先预览并取得用户确认，再正式写入。
- 不静默跳过不支持的能力；需要 `--skip-unsupported` 时先说明影响。
- 不删除、提交、推送或发布，除非用户明确授权。
- 只报告实际运行过的命令和验证结果。

## 1. 确认来源与目标

用一句话复述目标，并确认：

- 来源：当前项目，或 `--config <文件或资产仓库目录>`；
- 目标：一个或多个 Adapter；
- scope：`project` 或 `user`；
- 是否允许写入。

检查 CLI：

```bash
npx jue --version
```

## 2. 生成预览

单目标项目同步：

```bash
npx jue apply --config <path> --adapter <target> --scope project --dry-run
```

多目标或用户空间同步：

```bash
npx jue apply --config <path> --adapter claude --scope user --dry-run
```

向用户展示目标的创建、更新、保留、降级和跳过项。首次使用先选择一个 Adapter；
不要用项目 footprint 推断用户目录授权。确认一个目标的路径和能力子集后，再逐个
扩大目标范围。

如果预览报告静态不支持能力，先解释能力名称和数量。用户同意跳过时才添加 `--skip-unsupported`，否则保持失败。

## 3. 确认后应用

```bash
npx jue apply --config <path> --adapter <target> --scope <project|user>
```

多目标（每个目标都完成 dry-run 后再执行）：

```bash
npx jue apply --config <path> --all --scope <project|user>
```

正式 apply 后等待目标原生确认。`unconfirmed` 表示缺少原生确认路径，不等于写入失败；`failed` 必须作为失败报告。

## 4. 验证

```bash
npx jue apply --config <path> --adapter <target> --scope <project|user> --check
npx jue inspect --diagnostics
```

多目标：

```bash
npx jue apply --config <path> --all --scope <project|user> --check
```

`--check` 非零时停止，先解释待定变更、漂移、未授权或不支持项。最后让目标 Agent 实际读取一个生成后的 Skill 或规则，确认能被发现；文件存在不等于 Agent 能使用。

## 交付摘要

1. **结果**：哪些目标已同步，是否保持原有文件可用。
2. **变更**：每个目标的创建、更新、保留和跳过项。
3. **验证**：dry-run、apply、check、diagnostics 和原生确认状态。
4. **风险**：未支持能力、漂移、未授权或未验证目标。
5. **下一步**：用户最值得处理的一项。
