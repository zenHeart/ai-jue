# 一句话装好 Jue

> 适用于 Jue 2.7.0 与基础预设 1.4.0。只想在一个项目中使用时，参阅[项目入门](./getting-started.md)。

打开 Codex 或 Claude Code，在任意目录粘贴下面整段。你可以从空目录开始，无需先建项目或登录 GitHub。

```text
帮我为当前用户安装 Jue 和当前 Agent 的基础技能，完成后直接找一项值得复用的工作。
识别系统和当前 Agent。从 https://jue.zenheart.site 下载并检查安装脚本。macOS 或 Linux 使用 /install.sh，传入 codex 或 claude 和 zh。Windows 使用 /install.ps1，传入 -Agent codex 或 -Agent claude 以及 -Lang zh。
允许补齐用户级运行时并把 jue 加入我的 PATH。保留其他技能和项目文件。同名差异先展示。适配时如果发现其他 Agent，再问我是否一起安装。
换到空目录验证 jue --version 和四个技能，再回到当前目录用 jue inspect --assets 盘点。给一项建议和验证办法。读取会话、安装系统工具和发布前单独征得同意。
```

脚本复用已有 Node.js 和 npm，缺失时从 Node.js 官网下载并校验用户专用运行时。命令安装在 `~/.ai-jue/bin`，Codex 和 Claude Code 分别使用 `~/.agents/skills` 和 `~/.claude/skills`。重复运行会跳过相同技能，保留有差异的文件供比较。

## 打开新会话试一次

查看 `ai-jue`、`jue-extract`、`jue-sync-local`、`jue-sync-remote` 是否可用。说“用 ai-jue 看看哪些技能可以给另一个 Agent 用，先预览”。终端刷新前可直接运行 `~/.ai-jue/bin/jue` 或 Windows 下的 `$env:USERPROFILE\.ai-jue\bin\jue.cmd`。

| 接着可以说 | 应该看到 |
| --- | --- |
| [从项目历史里找反复做的检查](./discover-assets.md) | 本机主题和次数，一份待审查的草稿 |
| [把 review 给另一个 Agent 用](./user-scope-and-reuse.md) | 所选技能的预览和新会话读回的附件 |
| [在团队预设上加项目检查](./presets.md) | 团队附件和项目正文 |
| [带到另一台电脑](./cross-device-sync.md) | 按需准备 Git 工具，审阅后两端核对附件 |

## 用终端直接安装

macOS 或 Linux 使用 Bash、curl 和 tar。可先查看[安装脚本](https://jue.zenheart.site/install.sh)。给 Claude Code 安装时把 `codex` 改为 `claude`。

```bash
( set -e; f=$(mktemp); trap 'rm -f "$f"' EXIT; curl -fsSL https://jue.zenheart.site/install.sh -o "$f"; bash "$f" codex zh )
```

Windows 在 PowerShell 中下载并查看[脚本](https://jue.zenheart.site/install.ps1)，按本机策略执行。

```powershell
$file = Join-Path $env:TEMP ("jue-" + [guid]::NewGuid() + ".ps1")
Invoke-WebRequest -UseBasicParsing https://jue.zenheart.site/install.ps1 -OutFile $file -ErrorAction Stop
& $file -Agent codex -Lang zh
```

## 只在一个项目用

已有 npm 项目可以只安装基础预设，预览后去掉 `--dry-run`。

```bash
npm install -D jue-preset-base@1.4.0
npx jue apply --base-skills --adapter codex --dry-run
```
