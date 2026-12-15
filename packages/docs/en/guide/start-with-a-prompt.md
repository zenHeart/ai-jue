# Set up Jue with one prompt

> For Jue 2.7.0 and base preset 1.4.0. For a single project, follow the [project guide](./getting-started.md).

Open Codex or Claude Code in any folder and paste the entire prompt. You can start with an empty directory and no GitHub account.

```text
Install Jue and the starter skills for my current Agent and user account. Then suggest one useful thing to reuse.
Identify the OS and current Agent. Download and inspect the installer from https://jue.zenheart.site. On macOS or Linux run /install.sh with codex or claude and en. On Windows run /install.ps1 with -Agent codex or -Agent claude and -Lang en.
Install missing user-level prerequisites and put jue on my PATH. Preserve my other skills and project files. Show same-name differences first. Ask about other Agents at adaptation time.
Verify jue --version and all four skills from an empty directory. Return here and run jue inspect --assets. Suggest one next action and a check. Ask before inspecting history, installing system tools or publishing.
```

The script reuses compatible Node.js and npm or downloads and verifies a private runtime from Node.js. Jue lives in `~/.ai-jue/bin`. Codex and Claude Code use `~/.agents/skills` and `~/.claude/skills` respectively. Reruns skip identical skills and preserve differences for comparison.

## Try a fresh session

Check that `ai-jue`, `jue-extract`, `jue-sync-local` and `jue-sync-remote` are available. Ask “Use ai-jue to preview what I can take to another Agent.” Before the terminal refreshes use `~/.ai-jue/bin/jue` or `$env:USERPROFILE\.ai-jue\bin\jue.cmd` on Windows.

| Next request | Expected result |
| --- | --- |
| [Find repeated checks in this project](./discover-assets.md) | Local topics and counts, then a draft for review |
| [Use review in another Agent](./user-scope-and-reuse.md) | A preview and an attachment read in a fresh session |
| [Add a project check to a team preset](./presets.md) | Team attachments and project-specific instructions |
| [Take it to another computer](./cross-device-sync.md) | Prepare Git tools as needed and verify attachments on both devices |

## Install from the terminal

On macOS or Linux use Bash, curl and tar. Inspect the [installer](https://jue.zenheart.site/install.sh) first if desired. Use `claude` instead of `codex` for Claude Code.

```bash
( set -e; f=$(mktemp); trap 'rm -f "$f"' EXIT; curl -fsSL https://jue.zenheart.site/install.sh -o "$f"; bash "$f" codex en )
```

On Windows, download and inspect the [script](https://jue.zenheart.site/install.ps1) in PowerShell and follow local execution policy.

```powershell
$file = Join-Path $env:TEMP ("jue-" + [guid]::NewGuid() + ".ps1")
Invoke-WebRequest -UseBasicParsing https://jue.zenheart.site/install.ps1 -OutFile $file -ErrorAction Stop
& $file -Agent codex -Lang en
```

## Install in just one project

In an existing npm project install the base preset alone. Review the plan and remove `--dry-run` to apply.

```bash
npm install -D jue-preset-base@1.4.0
npx jue apply --base-skills --adapter codex --dry-run
```
