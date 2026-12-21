# ai-jue

简体中文 · [English](README.en.md)

**一次沉淀，跨项目、跨 Agent、跨设备复用你的 AI 开发经验。**

你和 Claude Code 排查了一次线上故障，整理出一份审查清单。下周换到 Codex，怎样让它沿用这份清单？同事在另一个项目补了一条检查，你又该更新哪一份？

ai-jue 帮你把验证过的做法和附件一起保存，选定一份原件，按需交给不同的 Agent。可以先[试一句提示词](#典型场景)，也可以[带着已有技能换一个 Agent](#把一份审查清单交给-codex)。

## 为什么叫 ai-jue (AI 诀)？

**“诀” (jué)**，在中文语境里代表着高浓度的知识沉淀与极其高效的操作指引。

- **口诀 (Mnemonic)** 将复杂的工程指令化繁为简，易于记忆与传播。比如“先复现，再修复，最后补回归”。
- **秘诀 (Secret Recipe)** 是开发者在特定领域沉淀下来的独到 AI 互动策略。比如审查支付代码时，让 Agent 先找重复扣款的路径。
- **诀窍 (Knack)** 是影响结果的关键细节。比如让它用同一个订单号重放请求，检查实际扣款次数。

项目命名为 **ai-jue**，寄托了一个想法，让它成为开发者的 **“AI 经验过滤器”**。一次对话里有很多尝试，值得留下的是你能讲清楚、能验证、愿意再用的方法。

## 为什么需要 ai-jue？

- **配置碎片化**。同一条约定散落在 `CLAUDE.md`、`AGENTS.md` 和各个技能目录里。先找出来源，能直接共用的文件就共用，需要转换时预览目标和差异。
- **经验碎片化**。有效的提示词留在对话里，检查清单留在个人笔记里。把步骤写进 `SKILL.md`，把清单放在相邻的 `references/`，一起评审。团队可以把成熟的做法组合成预设（Preset），项目只维护自己的差异。

**ai-jue 的使命是将开发者高价值的 AI 开发能力标准化、工程化和资产化，成为 AI 开发领域的 ESLint。** 对团队来说，这意味着新人能复用一套经过审查的方法，改动有记录，更新后有办法验证。

## 典型场景

直接把第二列发给当前 Agent 就能开始。结果符合预期后，挑一项下次还会做的事保存下来。

| 场景 | 复制这句 Prompt | 你会先得到 | 下次复用什么 |
| --- | --- | --- | --- |
| 实现功能 | 增加 [功能]，先给影响范围和验证方案，等我确认后再实现。 | 最小计划、文件清单、验证命令 | 团队的变更前检查表 |
| 修复缺陷 | 按 [步骤] 复现，定位根因，做最小修复并补回归测试。 | 复现证据、根因、修复范围 | 脱敏用例和回归步骤 |
| 代码审查 | 按严重程度审查当前改动，每个问题给出文件、行号和证据。 | 按优先级排列的问题清单 | review 技能和检查清单 |
| 理解项目 | 按用户请求到数据流解释主流程，标出关键入口和风险点。 | 可追踪的主流程与关键文件 | 新人走读项目的提问顺序 |

## 快速开始

### 把一份审查清单交给 Codex

假设当前 npm 项目已有 `.claude/skills/review/SKILL.md`，其中要求读取 `references/check.md`。空项目可以[用这两个示例文件试一次](https://jue.zenheart.site/guide/getting-started.html)。

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

先核对整份预览。示例只应新增 `.agents/skills/review/` 下的正文和附件。已有项目可能还包含规则、脚本或 MCP 配置。确认范围后执行下面两行。

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

`--check` 返回 0 表示文件一致。新开 Codex 会话，选择 `$review`，请它读出清单中的测试标记，再和原件比对。找不到时[核对技能的实际加载路径](https://jue.zenheart.site/guide/agent-quickstarts.html)。这条路径继续在 Claude Code 源目录维护。

### 让 Agent 帮我安装和发现技能

从 2.x 升级到 3.x 前，请先备份原件并停用原有同步任务。选择 Codex、Claude Code 或 Grok Build，复制下面整段。

```text
请为当前用户安装 Jue 和当前 Codex、Claude Code 或 Grok Build 的 jue 技能。先识别系统和当前 Agent，下载并检查对应脚本。仅在脚本和 npm 均提供 3.1.2 时继续。
macOS 或 Linux 用 https://jue.zenheart.site/install.sh，传入 codex、claude 或 grok 和 zh。Windows 用 https://jue.zenheart.site/install.ps1，传入 -Agent codex、-Agent claude 或 -Agent grok 和 -Lang zh。
补齐用户级 Node.js 和 npm，将 jue 加入 PATH。保留项目文件和已有技能，同名差异先展示。验证 jue --version、当前 Agent 的 jue/SKILL.md 和 references/ 下的六份文件。若沙箱阻止写入，只为本次安装请求授权。无法授权时，说明缺少什么，给我适合当前系统和 Agent 的终端安装命令。验证通过再继续。
回到当前目录运行 jue inspect --assets，推荐一项能复用的技能和验证方法。没有候选就请我示范一次。读取历史、安装到其他 Agent、安装系统工具、发布或开启后台同步前先问我。
```

新开会话，在 Codex 选择 `$jue`，在 Claude Code 输入 `/jue`，在 Grok Build 说“使用 jue 技能”。接着任选一句。

- 找出项目里最值得复用的一个技能，告诉我来源和附件。
- 把 review 和清单一起收进项目，同名先比较。
- 用团队清单配上本项目的检查要求，先预览给 Codex。
- 把 review 带到另一台电脑，先列出会离开本机的文件。

新开目标会话，让它读出附件中一行无敏感信息的文字，再和原件核对。

## 从个人经验到团队标准

1. [发现](https://jue.zenheart.site/guide/discover-assets.html)项目里的原件和附件。新方法先用无敏感信息的样例验证。
2. 想让项目接手维护时，在生成副本前[收录选中的技能](https://jue.zenheart.site/guide/migration.html)。把项目原件放在 `.agents/skills/`，提交给团队评审。
3. 多个项目需要同一套做法时，[创建预设](https://jue.zenheart.site/guide/creating-a-preset.html)，用 `jue.config.js` [组合团队约定和项目检查](https://jue.zenheart.site/guide/presets.html)。
4. 个人常用技能可以[跨项目复用](https://jue.zenheart.site/guide/user-scope-and-reuse.html)。换电脑前[审查同步范围](https://jue.zenheart.site/guide/cross-device-sync.html)，在另一端用新会话核对附件。

[安装](https://jue.zenheart.site/guide/start-with-a-prompt.html) · [组合](https://jue.zenheart.site/guide/presets.html) · [同步](https://jue.zenheart.site/guide/cross-device-sync.html) · [预设](https://jue.zenheart.site/ecosystem/presets.html) · [插件](https://jue.zenheart.site/ecosystem/plugins.html) · [Developer](DEVELOPER.md) · [MIT](LICENSE)
