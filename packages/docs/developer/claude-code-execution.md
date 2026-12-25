# Claude Code 执行手册

先按[交付计划](delivery-plan.md)运行候选包回归。一次选一个目标和一套合成样本，共享合同变化后重跑相关 Adapter 的读写与原生验证。

## 用户技能读回

1. 在隔离用户目录生成只含合成文本的技能。将随机标记写进附件，提示词和技能正文只描述附件位置。
2. 在另一个目录新开会话。先确认技能列表，再显式调用并要求只返回附件内容。检查调用事件、读取位置及返回值。
3. 分别记录发现、实际调用和标记匹配。工具受限或服务不可用时保留未核验状态。仅保留脱敏结论。

### 原生清单的隔离边界

Windows 上先比较测试目录与系统账户的用户目录。[Codex 0.179.0 的用户技能搜索逻辑](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/ext/skills/src/host_roots.rs#L149-L166)通过 [dirs 6.0 的系统目录](https://docs.rs/dirs/6.0.0/dirs/fn.home_dir.html)查找 `.agents/skills`（2026-12-21 核对）。仅重定向 `HOME`、`USERPROFILE` 时，Node 和 Codex 可能读取不同的目录。使用当前账户的系统用户目录，分别记录项目发现和用户发现。

macOS 上使用已有桌面会话和空白工作目录验证 Claude。初始化超时时先记录是否收到清单响应，检查本次测试进程是否已退出。系统钥匙串交互阻塞时保留未核验状态。显式指定额外目录的发现结果单独记录，用户级自动发现需在默认搜索范围内复核。

macOS 和 Linux 上，清单脚本为每次探测创建独立进程组。无论收到有效回复还是超时，脚本都会清理该组内残留的助手进程。删除测试目录前，确认没有进程仍在使用它。若进程退出时清理操作报告权限错误，脚本会短暂等待客户端关闭，再检查进程组。只有确认进程组消失才解除清理错误。无效回复仍会导致探测失败。

运行 `node scripts/smoke-personal-sync.js --native` 时，脚本从当前用户目录创建随机命名的合成技能，检查 Codex 和 Claude 清单后清理。Windows 上会使用系统用户目录。单独运行 `scripts/verify-personal-skill.js` 时，从空目录启动，用 `JUE_NATIVE_HOME` 指定样本根目录，用 `JUE_NATIVE_SKILL_NAME` 指定样本名称。

Windows 子进程需要继承 `PATH`、`SystemRoot`、`ComSpec` 和 `PATHEXT` 才能按预期查找命令。检查受限 PowerShell 时，分别验证语言模式、子命令退出码和预期输出。单独记录 Codex 原生沙箱的结果。

### 清单探针使用的固定样本

在样本根目录的 `.agents/skills/review/` 和 `.claude/skills/review/` 下各准备一份以下 `SKILL.md`，在两个目录的 `references/check.md` 中分别写入 `test marker`（无尾部换行）。同名时保留原件，同时更换目录名、正文中的 name 和环境变量。

```md
---
description: Review fixture
name: review
---

version one
```

脚本先核对两份正文与附件。存在同名的 `.claude/commands/review.md` 时停止。Codex 清单必须返回启用的用户技能、预期路径和描述。Claude Code 初始化清单必须只有一个同名条目，描述与样本一致，且来源为 `user`。当客户端省略 `source` 时，只接受与样本描述完全匹配并以 ` (user)` 结尾的条目。清单验证后，按上文另用随机附件验证实际调用。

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
