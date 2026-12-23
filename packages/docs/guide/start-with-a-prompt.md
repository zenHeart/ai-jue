# 一句话装好 Jue

> 从旧版升级到 3.2 前，先备份原件并停用原同步任务。只想在一个项目中使用时，参阅[项目入门](./getting-started.md)。

打开 Codex、Claude Code 或 Grok Build，在任意目录粘贴下面整段。你可以从空目录开始，无需先建项目或登录 GitHub。

```text
<!-- @include: ./setup.txt -->
```

脚本复用已有 Node.js 和 npm，缺失时从 Node.js 官网下载并校验用户专用运行时。命令安装在 `~/.ai-jue/bin`，Codex 和 Grok Build 共用 `~/.agents/skills`，Claude Code 使用 `~/.claude/skills`。重复运行会跳过相同技能，保留有差异的文件供比较。

**从 3.1 升级**时，Jue 会核对安装记录和整个 `jue` 技能目录。核对通过后，安装器将旧版的四份附加参考文档备份到 `~/.ai-jue/backups/starter/` 下，再从技能目录移出。自定义了 `JUE_HOME` 时，在该目录下找 `backups/starter/`。如果出现冲突，请保留技能目录和安装记录，先比较本地改动，再用 `jue --version` 核对当前版本。

**终端能显示版本，新会话却找不到技能时**，请允许安装器写入用户技能目录。若当前会话无法申请权限，在自己的终端用同一 Agent 的[安装命令](#terminal)再运行一次。

**怎样确认附件齐全？** 安装器会用所装基础预设复查入口和附件。如果安装时选了 Codex，用下面的命令只读检查文件。

```bash
jue apply --base-skills --scope user --adapter codex --check
```

用安装时的目标（`codex`、`claude` 或 `grok`）。检查失败时保留本地文件，先比对缺失或改动的附件。检查通过后，新开会话选择 `jue`，请它从 `references/reuse.md` 读出一条复用前的检查，与本地原文核对。

## 用一个入口复用各种能力 {#ask}

新开会话，在 Codex 选择 `$jue`，在 Claude Code 输入 `/jue`。接着用自己的话说目标。下面每一句都可以单独使用。

在 Grok Build 直接说“使用 jue 技能”。在本机用 `grok inspect --json` 核对实际加载的位置，对外只分享验证结论。

| 我想做的事 | 直接说 | 先核对什么 |
| --- | --- | --- |
| [适配整套项目配置](./local-preset-development.md) | 比较同一份预设在 Claude Code 和 Codex 的规则、命令、子 Agent、Hooks 和 MCP，先预览。 | 文件路径、降级和缺失项 |
| [发现](./discover-assets.md) | 看看这个项目里哪些技能值得复用，只推荐一个。 | 来源、用途和附件 |
| [提取](./discover-assets.md) | 从这个项目的本地会话提炼重复检查，只给我脱敏草稿。 | 依据和验证方法 |
| [沉淀](./migration.md) | 把 Claude Code 的 review 连同清单收进项目，同名先比较。 | 要新增的文件和差异 |
| [复用](./user-scope-and-reuse.md) | 让我的 Codex 在每个项目都能用 review，先预览。 | 用户目录和附件 |
| [制作团队预设](./creating-a-preset.md) | 把我们反复用的交接规范做成一个预设，先列出各 Agent 能用的规则、命令和工具。 | 原文件、打包清单和两个目标的预览 |
| [组合](./presets.md) | 在团队预设上加一条项目检查，保留原来的清单。 | 项目正文和团队附件 |
| [同步](./cross-device-sync.md) | 把 review 带到另一台电脑，先告诉我会分享哪些文件。 | 私有仓、版本和接收范围 |

这张表覆盖最常见的技能入口。需要管理其他能力时，仍然使用同一条预览、应用、核对路径：

| 复用问题 | 选择的能力 | 先核对什么 |
| --- | --- | --- |
| 每次会话都要知道项目边界 | 项目上下文 | 新会话读取到的正文和来源 |
| 所有改动都要遵守同一条约束 | 规则 | 目标规则路径和降级提示 |
| 想用一句话触发固定流程 | 命令 | 触发入口和生成输出 |
| 需要独立角色复核 | 子 Agent | 角色入口和权限边界 |
| 会话开始或工具事件要自动执行动作 | Hook | 事件、脚本风险和目标配置 |
| Agent 需要访问外部服务 | MCP | 服务地址、权限和本机凭据边界 |

例如，复用完成后在另一个项目新开 Codex 会话，选中 `review`，让它读出清单里的一行无敏感信息的文字。用原文件核对结果。需要排查时再看[基础预设包含的技能](../ecosystem/presets.md)和[加载路径](./agent-quickstarts.md)。

## 终端安装 {#terminal}

想直接操作时，选系统并复制一段。示例给 Codex 安装，按客户端把 `codex` 改为 `claude` 或 `grok`。macOS 和 Linux 需要 Bash、curl 和 tar。Windows 按本机 PowerShell 执行策略运行。可先查看 [Bash 脚本](https://jue.zenheart.site/install.sh)或 [PowerShell 脚本](https://jue.zenheart.site/install.ps1)。

<!-- #region install -->
::: code-group

```bash [macOS / Linux]
( set -e; f=$(mktemp); trap 'rm -f "$f"' EXIT; curl -fsSL https://jue.zenheart.site/install.sh -o "$f"; bash "$f" codex )
```

```powershell [Windows PowerShell]
$file = Join-Path $env:TEMP ("jue-" + [guid]::NewGuid() + ".ps1")
Invoke-WebRequest -UseBasicParsing https://jue.zenheart.site/install.ps1 -OutFile $file -ErrorAction Stop
& $file -Agent codex
```

:::
<!-- #endregion install -->

## 只在一个项目用

已有 npm 项目可以只安装基础预设，预览后去掉 `--dry-run`。

```bash
npm install -D jue-preset-base@3.2.0
npx jue apply --base-skills --adapter codex --dry-run
```
