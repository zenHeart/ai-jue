# 更新资产、处理冲突和回退

对 `/jue`（Codex 中用 `$jue`）说“找到 review 应该维护的那一份，比较本地改动，预览更新影响”。保留本机差异，解决冲突后用新会话核对附件。

## 先找应该改的那份

| 变更 | 修改位置 |
| --- | --- |
| 团队规则、子 Agent、Hook 或 MCP | 改[预设原件](./creating-a-preset.md)，更新项目依赖，按[目标逐项核对](./local-preset-development.md)后重新应用 |
| 直接从 Claude Code 适配的技能 | `.claude/skills/`，再次使用 `apply --from claude` |
| 已收录的项目清单 | `.agents/skills/review/references/check.md` |
| 团队通用清单 | [本地预设](./local-preset-development.md)或升级已发布预设并提交依赖锁 |
| 多台设备上的个人技能 | [比较并发布个人版本](./cross-device-sync.md) |

<details><summary>手动更新和诊断</summary>

## 预览变更，再更新

从已配置的项目运行以下命令。先核对路径和删除项，应用后重新检查。团队附件更新时，项目特有的清单应该保持原样。

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

- 同一技能从多个预设进入项目时，按[合并顺序](./configuration-guide.md)检查最终正文和每个附件。
- 目标文件被手工改过时，先备份差异，把要保留的内容合回来源。再次预览，确认冲突已解决。
- 需要回退时，恢复上一个已审查的来源、配置和锁文件，按锁重新安装依赖，再预览和应用。
- `--check` 返回 3 时查看待写入项和冲突，返回 4 时核对授权。退出码见 [CLI](../reference/cli/)。

## 文件一致，Agent 还没看到

核对工作目录、用户范围和同名副本，打开[新的 Agent 会话](./agent-quickstarts.md)。需要检查适配器解析与待写入项时运行以下诊断。

```bash
npx jue inspect --extension ai-jue-adapter-codex --diagnostics
```

</details>
