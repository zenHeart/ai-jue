# Set up Jue with one prompt

> For Jue 2.7.0 and base preset 1.4.0. For a single project, follow the [project guide](./getting-started.md).

Open Codex or Claude Code in any folder and paste the entire prompt. You can start with an empty directory and no GitHub account.

```text
<!-- @include: ./setup.txt -->
```

The script reuses compatible Node.js and npm or downloads and verifies a private runtime from Node.js. Jue lives in `~/.ai-jue/bin`. Codex and Claude Code use `~/.agents/skills` and `~/.claude/skills` respectively. Reruns skip identical skills and preserve differences for comparison.

## Use one skill for everyday tasks {#ask}

Open a fresh session. Select `$ai-jue` in Codex or type `/ai-jue` in Claude Code. Follow it with a request in your own words. Each example works independently.

| Task | What to say | What to check first |
| --- | --- | --- |
| [Discover](./discover-assets.md) | Find one skill in this project worth reusing. | Source, purpose and attachments |
| [Extract](./discover-assets.md) | Find recurring checks in local sessions for this project. Show a redacted draft only. | Evidence and a repeatable check |
| [Capture](./migration.md) | Save Claude Code’s review skill and checklist in this project. Compare duplicates first. | New files and differences |
| [Reuse](./user-scope-and-reuse.md) | Preview making review available in Codex across my projects. | User folder and attachments |
| [Compose](./presets.md) | Add a project check to our team preset. Keep its checklist. | Local instructions and shared files |
| [Sync](./cross-device-sync.md) | Take review to my second computer. Show me what I would share first. | Private repository, revision and scope |

After reusing a skill, open Codex in a second project. Select `review` and ask it to read a harmless line from the checklist. Compare it to the original. For troubleshooting see [included skills](../ecosystem/presets.md) and [Agent discovery paths](./agent-quickstarts.md).

## Install from a terminal {#terminal}

Choose your system and copy one block. For Claude Code replace `codex` with `claude`. macOS and Linux use Bash, curl and tar. Follow local execution policy in Windows PowerShell. Inspect the [Bash installer](https://jue.zenheart.site/install.sh) or [PowerShell installer](https://jue.zenheart.site/install.ps1) first.

<!-- #region install -->
::: code-group

```bash [macOS / Linux]
( set -e; f=$(mktemp); trap 'rm -f "$f"' EXIT; curl -fsSL https://jue.zenheart.site/install.sh -o "$f"; bash "$f" codex en )
```

```powershell [Windows PowerShell]
$file = Join-Path $env:TEMP ("jue-" + [guid]::NewGuid() + ".ps1")
Invoke-WebRequest -UseBasicParsing https://jue.zenheart.site/install.ps1 -OutFile $file -ErrorAction Stop
& $file -Agent codex -Lang en
```

:::
<!-- #endregion install -->

## Install in just one project

In an existing npm project install the base preset alone. Review the plan and remove `--dry-run` to apply.

```bash
npm install -D jue-preset-base@1.4.0
npx jue apply --base-skills --adapter codex --dry-run
```
