# Claude Code 执行手册

先按[交付计划](delivery-plan.md)运行候选包回归。一次选一个目标和一套合成样本，共享合同变化后重跑相关 Adapter 的读写与原生验证。

## 用户技能读回

1. 在隔离用户目录生成只含合成文本的技能。将随机标记写进附件，提示词和技能正文只描述附件位置。
2. 在另一个目录新开会话。先确认技能列表，再显式调用并要求只返回附件内容。检查调用事件、读取位置及返回值。
3. 分别记录发现、实际调用和标记匹配。工具受限或服务不可用时保留未核验状态。仅保留脱敏结论。

## Claude 原生验证

Claude Adapter 的完成证据必须来自临时隔离项目。先运行目标官方静态校验，再运行
确定性的非交互验证：

```bash
claude plugin validate <generated-plugin>
claude --bare -p "<deterministic fixture task>" \
  --plugin-dir <generated-plugin> \
  --output-format stream-json \
  --verbose \
  --allowedTools "<minimum tools>"
```

测试工具必须解析 `system/init`：

- 生成的 Plugin 出现在 `plugins`；
- `plugin_errors` 为空；
- 实际可见 tools、MCP 和 Plugin inventory 与 fixture 预期一致；
- 最终 `result` 成功，并能证明至少一个生成能力被发现或调用。

需要 settings、MCP 或 custom agents 时，只通过 `--settings`、`--mcp-config`、
`--agents` 显式装载。fixture 不依赖用户目录、自动记忆或机器上的既有 Claude
配置。权限使用满足测试的最小 `--allowedTools` 集合。

## 交接合同

每个任务的输出必须包含：

```text
task_id
status
owned_paths
official_evidence
fixture_cases
changes
commands_run
logical_results
native_results
security_results
remaining_risks
next_ready_task
```

`status` 是 `done`/`blocked`/`ready`/`in_progress` 之一；`changes` 列出实际改动的
文件路径（不是产物描述）；`security_results` 记录敏感引用/凭据类检查的结果，即使
该任务未触及也需显式写"不适用"，不能省略；`next_ready_task` 是按 Delivery Plan
依赖判定的下一个 `ready` 任务 ID，用于交接。

Lead 只接受可从干净 worktree 重放的证据。单测与 schema 证明逻辑事实；官方
validate、inventory、headless 或真实读取证明运行时事实。任何一类缺失时任务保持
`blocked`，不能以文字总结代替。
