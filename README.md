# ai-jue

简体中文 · [English](README.en.md)

**一次沉淀，跨项目、跨 Agent、跨设备复用你的 AI 开发经验。**

你和 Claude Code 排查了一次重复扣款，整理出一份审查清单。下周换到 Codex，怎样让它沿用这份清单？同事补了一条重试检查，你又该更新哪一份？

Jue 帮你发现已有的 Agent 能力，组装成[团队预设](https://jue.zenheart.site/guide/creating-a-preset.html)，再由适配器转换成各个 Agent 的原生文件。项目上下文、规则、命令、技能、子 Agent、Hooks 和 MCP 配置都可以一起维护。团队通过项目和预设版本同步变更，个人能力还可以跨设备同步。

技能是可调用的流程资产。项目上下文、规则、命令、子 Agent、Hooks 和 MCP 连接也都可以独立发现、组合、适配和验证。Preset 负责组合与版本化，Adapter 负责把同一份能力映射成目标 Agent 的原生产物。

当前仓库内置 Adapter 覆盖 Claude Code、Codex、Antigravity / Agy、WorkBuddy、OpenClaw 和 Hermes。Grok Build 通过共享技能目录接入，原生调用确认按其支持画像单独核对。

可以[用两个示例文件试一次](#把一份审查清单交给-codex)，也可以[从你遇到的问题开始](#典型场景)。

不安装也可以先复制一段 Prompt，确认这种协作方式适合当前任务：

```text
你是我的工程协作助手。先阅读当前项目，复述我的目标，然后给出最小计划、影响范围和验证方式。确认方向后小步实现，保持现有行为兼容，最后只报告实际执行过的检查。

我的任务是：[描述任务]
```

## 为什么叫 ai-jue (AI 诀)？

**“诀” (jué)**，在中文语境里代表着高浓度的知识沉淀与极其高效的操作指引。

- **口诀 (Mnemonic)** 将复杂的工程指令化繁为简，易于记忆与传播。比如在支付审查清单里写下“同一订单，多次请求，只扣一次”。
- **秘诀 (Secret Recipe)** 是开发者在特定领域沉淀下来的独到 AI 互动策略。比如审查支付代码时，让 Agent 先找重复扣款的路径。
- **诀窍 (Knack)** 是影响结果的关键细节。比如让它用同一个订单号重放请求，检查实际扣款次数。

项目命名为 **ai-jue**，寄托了一个想法，让它成为开发者的 **“AI 经验过滤器”**。一次对话里有很多尝试，值得留下的是你能讲清楚、能验证、愿意再用的方法。

## 为什么需要 ai-jue？

- **配置碎片化**。同一条约定散落在 `CLAUDE.md`、`AGENTS.md` 和各个技能目录里。先找出来源，能直接共用的文件就共用，需要转换时预览目标和差异。
- **经验碎片化**。有效的提示词留在对话里，检查清单留在个人笔记里。把步骤写进 `SKILL.md`，把清单放在相邻的 `references/`，一起评审。团队可以把成熟的做法组合成预设（Preset），项目只维护自己的差异。

**ai-jue 的使命是将开发者高价值的 AI 开发能力标准化、工程化和资产化，成为 AI 开发领域的 ESLint。** 对团队来说，这意味着新人能复用一套经过审查的方法，改动有记录，更新后有办法验证。

## 典型场景

[安装 Jue](https://jue.zenheart.site/guide/start-with-a-prompt.html) 后新开会话，在 Codex 选择 `$jue`，在 Claude Code 输入 `/jue`，在 Grok Build 说“使用 jue 技能”。先选一条描述当前问题的请求，再决定把结果保存为哪种能力资产。

### 先解决一次问题

这些请求先给出可执行的计划和证据。确认方法会再次使用后，再把它保存为项目上下文、规则、命令、技能或其他能力。

| 场景 | 复制这句 Prompt | 你会先得到 | 适合沉淀为 |
| --- | --- | --- | --- |
| 实现功能 | 增加 [功能]，先给影响范围和验证方案，等我确认后再实现。 | 最小计划、文件清单、验证命令 | 项目上下文、规则或命令 |
| 修复缺陷 | 按 [步骤] 复现，定位根因，做最小修复并补回归测试。 | 复现证据、根因、修复范围 | 技能与脱敏附件 |
| 代码审查 | 按严重程度审查当前改动，每个问题给出文件、行号和证据。 | 按优先级排列的问题清单 | 规则、技能与审查附件 |
| 理解项目 | 按用户请求到数据流解释主流程，标出关键入口和风险点。 | 可追踪的主流程与关键文件 | 项目上下文或复核 Agent |

| 你遇到的问题 | 可以这样告诉 Jue | 怎么知道起作用了 |
| --- | --- | --- |
| [每次都要重新解释排查方法](https://jue.zenheart.site/guide/discover-assets.html) | 把刚才验证过的重复扣款排查步骤整理成技能，附上脱敏用例，先给我看草稿。 | 别人能否按步骤用同一订单号重放请求，核对扣款次数？ |
| [从 Claude Code 换到 Codex](https://jue.zenheart.site/guide/getting-started.html) | 保留 Claude 原件，先预览给 Codex 的文件，包括 review 的检查清单。 | 逐项核对预览。应用后，在 Codex 新会话里读回清单。 |
| [想把个人经验交给项目维护](https://jue.zenheart.site/guide/migration.html) | 只预览收录 Claude 的 review 和附件，同名先比较。 | 核对差异和冲突，再决定是否由项目维护原件。 |
| [每个项目都要复制同一个技能](https://jue.zenheart.site/guide/user-scope-and-reuse.html) | 把项目的 review 放到我的 Claude Code 用户目录，先预览。 | 应用后打开另一个项目，核对加载路径和附件。 |
| [两种 Agent 要执行同一套交接规范](https://jue.zenheart.site/guide/local-preset-development.html) | 预览团队预设在 Claude Code 和 Codex 中的规则、命令和工具连接，标出差异。 | Claude 生成独立规则文件，Codex 合入 AGENTS.md。确认哪些连接需要单独配置。 |
| [团队清单少了一项项目特有的检查](https://jue.zenheart.site/guide/presets.html) | 保留团队预设里的清单，只给这个项目加一条重试检查，先预览给 Codex。 | 新会话能同时读到团队附件和项目新增的要求。 |
| [换电脑后找不到原来的技能](https://jue.zenheart.site/guide/cross-device-sync.html) | 列出同步 review 时会离开本机的文件，先别发布。 | 先确认分享范围。授权同步后，在另一台设备核对附件。 |

### Jue 可以保存和适配什么

| 反复出现的内容 | 保存为 | 验证时关注 |
| --- | --- | --- |
| 每次会话都要先说明项目边界 | 项目上下文（`AGENTS.md`、`CLAUDE.md` 等） | 新会话是否读到项目要求 |
| 所有改动都要遵守的约束 | 规则（`rules/`） | 目标 Agent 的规则路径或降级提示 |
| 一句话触发的固定流程 | 命令（`commands/`） | 触发入口和生成的输出 |
| 可反复执行的步骤和检查清单 | 技能（`skills/`）及附件 | 正文、`references/` 和来源是否一致 |
| 需要独立角色复核的任务 | 子 Agent（`agents/`） | 角色入口和只读边界 |
| 会话或工具事件上的自动动作 | Hook（`hooks/`） | 事件、脚本风险和目标配置 |
| Agent 要调用的外部服务 | MCP（`mcp`） | 服务地址、权限和本机凭据边界 |
| 多项能力的团队组合 | Preset | 依赖版本、组合结果和各 Agent 差异 |
| 新 Agent 或扩展能力的接入 | Extension 与 Adapter | 读写往返、Artifact 差异和原生确认 |

## 快速开始

### 把一份审查清单交给 Codex

先在空 npm 项目里[准备两个示例文件](https://jue.zenheart.site/guide/getting-started.html)。示例技能 `review` 会从 `.claude/skills/review/references/check.md` 读出一行标记。用它验证清单能否跟着技能一起到达 Codex。

下面的命令读取 Claude Code 项目配置，原件继续在 Claude 目录维护。如果只想收录一个技能交给项目维护，请在生成副本前走[单项收录](https://jue.zenheart.site/guide/migration.html)。

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

先核对整份预览。示例只应新增 `.agents/skills/review/` 下的正文和附件。已有项目可能还包含规则、脚本或 MCP 配置。确认范围后执行下面两行。

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

`--check` 返回 0 表示本次选中的文件与预期一致。新开 Codex 会话，选择项目里的 `$review`，请它读出清单标记，预期是 `test marker`。找不到时[核对实际加载路径](https://jue.zenheart.site/guide/agent-quickstarts.html)。

**再试一次更新。** 把 Claude 原件中的标记改成 `test marker v2`。再次预览，应当只有 `.agents/skills/review/references/check.md` 变化。应用并检查后，在新会话读回新标记。确认更新生效后，就可以换成自己的审查清单。

### 让 Agent 帮我安装 Jue

升级到 3.2 前，请先备份原件并停用原有同步任务。选择 Codex、Claude Code 或 Grok Build，复制下面整段。

```text
请为当前用户安装 Jue，并为当前 Codex、Claude Code 或 Grok Build 配置 jue 入口技能。先识别系统和当前 Agent，下载并检查对应脚本。仅在脚本和 jue-preset-base 均提供 3.2.0 时继续。
macOS 或 Linux 用 https://jue.zenheart.site/install.sh，传入 codex、claude 或 grok。Windows 用 https://jue.zenheart.site/install.ps1，传入 -Agent codex、-Agent claude 或 -Agent grok。
补齐用户级 Node.js 和 npm，将 jue 加入 PATH。保留项目文件和已有技能，同名差异先展示。核对 jue --version，确认安装器的 --base-skills 检查（--check）通过，当前 Agent 的 jue/SKILL.md 和 references/ 与所装基础预设一致。若沙箱阻止写入，只为本次安装请求授权。无法授权时，说明缺少什么，给我适合当前系统和 Agent 的终端安装命令。验证通过再继续。
回到当前目录运行 jue inspect --assets，列出 Agent 标记和可发现能力。想复用整套配置时，先问我来源和目标，再预览项目上下文、规则、命令、技能、子 Agent、Hook 和 MCP 的去向与缺项。只想复用一项时，推荐一个候选和验证方法。没有候选就请我示范一次。读取历史、安装到其他 Agent、安装系统工具、发布或开启后台同步前先问我。
```

安装完成后，新开会话，从[典型场景](#典型场景)选一个任务。

## 从个人经验到团队标准

1. [发现](https://jue.zenheart.site/guide/discover-assets.html)项目里的原件和附件。新方法先用无敏感信息的样例验证。
2. 想让项目接手维护时，在生成副本前[收录选中的能力](https://jue.zenheart.site/guide/migration.html)。把项目原件放在适合的能力目录，提交给团队评审。
3. 多个项目需要同一套做法时，[创建预设](https://jue.zenheart.site/guide/creating-a-preset.html)，用 `jue.config.js` [组合团队约定和项目检查](https://jue.zenheart.site/guide/presets.html)。
4. 个人常用能力可以[跨项目复用](https://jue.zenheart.site/guide/user-scope-and-reuse.html)。换电脑前[审查同步范围](https://jue.zenheart.site/guide/cross-device-sync.html)，在另一端用新会话核对附件。

[安装](https://jue.zenheart.site/guide/start-with-a-prompt.html) · [组合](https://jue.zenheart.site/guide/presets.html) · [同步](https://jue.zenheart.site/guide/cross-device-sync.html) · [预设](https://jue.zenheart.site/ecosystem/presets.html) · [插件](https://jue.zenheart.site/ecosystem/plugins.html) · [Developer](DEVELOPER.md) · [MIT](LICENSE)
