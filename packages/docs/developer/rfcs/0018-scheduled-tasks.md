# RFC-0018 · 跨 Agent 复用定时任务模板

> Proposed · 待评审。以下示例仅供讨论，当前版本不能直接运行。

## 背景与目标

“每周一到周五上海时间早上九点，整理交接清单，只留草稿。换台电脑后，先让我看看什么时候、在哪里跑。”

用户要复用做什么和何时做。带到第二台设备时，先检查下一次时间、执行位置、权限和结果去向，避免双跑。首次范围限定为独立新会话中的每日或每周提示任务。共享和预览都不注册任务。会话计时、任意脚本、云端付费执行、外发和设备间抢占不在本期范围。个人技能的后台接收仍独立运行。

## 目标差异

2026-12-22 核对公开文档和标记版本源码。下表记录结构与约束，原生执行待验收。

| 目标与依据 | 转换前必须确认 |
| --- | --- |
| [Codex](https://learn.chatgpt.com/docs/automations?surface=app) | 桌面独立任务用 RRULE，可选本地目录或 worktree。对话内任务沿用上下文。CLI、IDE 与 Web 的能力不同。 |
| [Claude Code](https://code.claude.com/docs/en/scheduled-tasks) · [Desktop](https://code.claude.com/docs/en/desktop-scheduled-tasks) · [Cloud](https://code.claude.com/docs/en/routines) | 会话循环使用本地 cron，有期限。桌面任务能补跑，云端裸 cron 使用 UTC。复制桌面 SKILL.md 只带提示内容。 |
| [OpenClaw](https://github.com/openclaw/openclaw/blob/v2026.12.16/docs/automation/cron-jobs/schedules.md) · [Gateway](https://github.com/openclaw/openclaw/blob/v2026.12.16/packages/gateway-protocol/src/schema/cron.ts#L591-L663) · [CLI](https://github.com/openclaw/openclaw/blob/v2026.12.16/docs/cli/cron.md) | v2026.12.16 有 at、every、cron。按调用方和 declarationKey 识别，更新检查修订。投递关闭和禁用消息工具是两个设置。 |
| [Hermes](https://hermesagent.com/docs/user-guide/features/cron) · [v1.0.8](https://github.com/NousResearch/hermes-agent/blob/v1.0.8/cron/job_definition.py#L86-L144) | 分发样例为 jobs 数组。按 ID 导入，新项暂停，旧项保留本地状态。内部导入函数的稳定性待核。 |
| [Antigravity](https://antigravity.google/docs/sidecars/) · [App](https://antigravity.google/docs/commands/automation/) · [CLI](https://antigravity.google/docs/commands/schedule/) | App 的 schedule sidecar 参数可含 CRON_TZ 和新对话命令。CLI 会话计时另行判断，禁止导入任意命令。 |
| [Grok Build CLI](https://docs.grok.com/build/features/background-tasks) · [Cloud](https://docs.grok.com/build/agents-window/cloud-agent/api/endpoints) | 循环可立即开始。云端 workflow.triggers 可组合事件与 cron，时区待核。 |
| [WorkBuddy](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Automation-Guide) | 表单区分本地、项目与云端。重复、有效期、权限和推送需逐项核对。公开写接口待核。 |
| [VS Code](https://code.visualstudio.com/docs/agents/reference/agent-plugin-reference#_automations-in-plugins) · [Import](https://code.visualstudio.com/docs/agents/run/automations#_share-an-automation) · [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/create-automations) | 本地 .automation.md 用 frontmatter 和提示正文，cron 只保留 local。导入重选环境，默认停用。云端另需仓库策略与身份。 |

## 候选方案和建议决策

- 用 Hook 表达时钟会丢失重复、时区和停用语义。技能描述如何做，单独复制技能也无法表达触发时间。
- 为每个 Agent 保存整份任务会带入当地会话、身份和历史。直接新增内置类型会扩大所有 Adapter 的合同。
- **建议**先复用 [RFC-0008](0008-extension-owned-capability-registry.md) 的命名空间能力和现有 Preset 引用。一天中的时间和星期是主要输入，cron 与 RRULE 由适配器处理。优先以 Hermes 分发文件和 OpenClaw 独立任务做离线往返。第二个目标能证明同一语义后再评估内置类型。转换由声明支持的 Adapter 承担，扩展注册类型本身不会给已有 Adapter 增加转换。

## 提议合同

预设作者写一份提示。下例的 `team/scheduled-task` 是拟议的扩展类型，需由消费项目明确选择提供它的 Extension。下例的工作日指周一到周五，不含节假日规则。

**`capabilities/handoff/prompt.md`**

```md
---
name: Team handoff
schedule:
  days: [MO, TU, WE, TH, FR]
  time: "09:00"
  timeZone: Asia/Shanghai
---
Summarize the latest handoff checklist. Return a draft for local review.
```

**`package.json`**

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "private": true,
  "files": ["capabilities"],
  "ai": {
    "capabilities": {
      "handoff": {"type": "team/scheduled-task", "source": "file:./capabilities/handoff"}
    }
  }
}
```

- 键 `handoff` 是稳定 ID，显示名可改。正文与名称均非空。星期使用不重复的 MO 至 SU，全选表示每日。时间为 24 小时制 HH:mm。时区为明确的 IANA 名称，随设备当地时间是需单独确认的另一种意图。相同 ID 定义不同、未知字段或无法完整表示时停止并列出差异，保留两份原件。
- **发现**只读用户选择的模板，报告执行面、版本、时间基准、到期、补跑、抖动和依赖。只含本机时间的来源先问是否跟随设备。拒绝将未知命令、会话引用、外发目标或授权嵌入提示。
- **组装与适配**按整项比较。预览并列源和目标的接下来三次触发时刻、执行地点、工作目录、会话类型、所需工具、预计调用次数和结果去向。夏令时跳过或重复的时刻、失联补跑和过期策略若不同或未知，保留模板并明确阻塞。不能用固定 UTC 偏移替代地区时区。
- **同步**只传经审查的模板。目标运行目录、原生 ID、账号、模型、权限、运行历史和启停状态留在设备。下载、预览、检查、更新和回退均不得自行启动任务。源设备仍在运行时展示重复风险，无法确认时禁止自动切换执行端。

### 预览示意

以 2026-12-20 为观察日。上海周一至周三 12 月 21、22、23 日 09:00 对应纽约 12 月 20、21、22 日 20:00（纽约当地为周日至周二）。只支持本地时区的目标应提示“此设备按纽约时间运行，无法保持上海 09:00。仅保存模板”。展示人员可读的日期和时区，生成表达式供展开检查。

## 安全、兼容和迁移

沿用 [RFC-0007](0007-hermes-cron-capability.md) 的 `tools.hermes.cron` 原有路径。当前 Jue 使用按 ID 建索引的对象，与 Hermes v1.0.8 分发示例的数组结构分开检验。禁止直接覆盖运行中的任务库或读取私有数据库。未知版本只给迁移报告。

在 [RFC-0010](0010-shared-assets-and-runtime.md) 的归属边界内，首期只生成可审阅的文件。后续如允许原生注册，必须另经授权并能原子创建暂停项、读回原生 ID 与状态。以来源、稳定 ID、目标实例及修订核对所有权，拒绝同名接管和过期更新。活动任务的正文或计划发生变化时只交付草稿。保留旧任务及其状态，撤回只恢复模板版本。需要停用、移除或恢复执行时单独确认。

## 验收与未决问题

1. 用固定时钟验证月界、跨日、夏令时、周日、缺失时区、离线和到期。两种格式往返后核对提示、时间和下三次触发。不能无损转换的用例必须报告原因。
2. 验证预览与检查无写入，重复导入零差异，同名冲突、并发修订、重放和中途失败保留原件。测试不得触发模型、连接器或系统调度器。
3. 文件生成、原生导入且停用、授权后一次运行、结果读回、暂停后不再执行分别验收。第一阶段只要求文件与离线合同。原生验证必须在单独批准的隔离环境中进行。

请评审首期是否限定为模板与离线预览，是否接受显式地区时区和日周子集，是否以 Hermes、OpenClaw 先验证。跟随设备时区、单次、间隔、原生注册和跨设备接管留待后续决定。
