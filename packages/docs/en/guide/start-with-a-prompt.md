# Set up Jue with one prompt

> Before upgrading to 3.2, back up originals and stop existing sync jobs. For a single project, follow the [project guide](./getting-started.md).

Open Codex, Claude Code or Grok Build in any folder and paste the entire prompt. You can start with an empty directory and no GitHub account.

```text
<!-- @include: ./setup.txt -->
```

The script reuses compatible Node.js and npm or downloads and verifies a private runtime from Node.js. Jue lives in `~/.ai-jue/bin`. Codex and Grok Build share `~/.agents/skills`. Claude Code uses `~/.claude/skills`. Reruns skip identical skills and preserve differences for comparison.

**Upgrading from 3.1** checks the installation record against the entire `jue` skill. On a match, the installer backs up the four extra reference files under `~/.ai-jue/backups/starter/` before removing them from the skill directory. With a custom `JUE_HOME`, look under `backups/starter/` there. If a conflict occurs, keep the skill and its records intact, compare local edits and check the active version with `jue --version`.

**If the terminal shows a version but the skill is missing**, allow the installer to write to your user skill directory. If the session cannot request access, run the [terminal installer](#terminal) for the same Agent in your own terminal.

**How do I verify the attachments?** The installer checks the entry point and attachments against the installed base preset. For a read-only check in Codex, run the following command.

```bash
jue apply --base-skills --scope user --adapter codex --check
```

Use the same target (`codex`, `claude` or `grok`) as the installer. On failure, keep local files and compare missing or modified attachments first. After the check passes, select `jue` in a fresh session. Ask it for one check before reuse from `references/reuse.md` and compare the answer with the local file.

## Reuse capabilities through one entry {#ask}

Open a fresh session. Select `$jue` in Codex or type `/jue` in Claude Code. Follow it with a request in your own words. Each example works independently.

In Grok Build ask it to use the `jue` skill. Run `grok inspect --json` locally to check which copy it found. Share only the result of the check.

| Task | What to say | What to check first |
| --- | --- | --- |
| [Adapt a project configuration](./local-preset-development.md) | Preview the same rules, commands, subagents, hooks and MCP in Claude Code and Codex. | Paths, conversion warnings and omissions |
| [Discover](./discover-assets.md) | Find one skill in this project worth reusing. | Source, purpose and attachments |
| [Extract](./discover-assets.md) | Find recurring checks in local sessions for this project. Show a redacted draft only. | Evidence and a repeatable check |
| [Capture](./migration.md) | Save Claude Code’s review skill and checklist in this project. Compare duplicates first. | New files and differences |
| [Reuse](./user-scope-and-reuse.md) | Preview making review available in Codex across my projects. | User folder and attachments |
| [Create a team preset](./creating-a-preset.md) | Turn our recurring handoff into one preset. Show which rules, commands and tools each Agent can use. | Source files, package contents and previews in two Agents |
| [Compose](./presets.md) | Add a project check to our team preset. Keep its checklist. | Local instructions and shared files |
| [Sync](./cross-device-sync.md) | Take review to my second computer. Show me what I would share first. | Private repository, revision and scope |

This table starts with the most common skill workflow. The same preview, apply and read-back path covers the other capabilities:

| Reuse problem | Capability to choose | Check first |
| --- | --- | --- |
| Every session needs the project boundaries | Project context | Read-back text and source |
| Every change must follow one constraint | Rule | Target path and degradation warning |
| A fixed workflow should start with one phrase | Command | Trigger and generated output |
| A task needs an independent reviewer | Subagent | Role entry point and permission boundary |
| A session or tool event needs an automatic action | Hook | Event, script risk and target configuration |
| An Agent needs an external service | MCP | Service address, permissions and local credential boundary |

After reusing a skill, open Codex in a second project. Select `review` and ask it to read a harmless line from the checklist. Compare it to the original. For troubleshooting see [included skills](../ecosystem/presets.md) and [Agent discovery paths](./agent-quickstarts.md).

## Install from a terminal {#terminal}

Choose your system and copy one block. Replace `codex` with `claude` or `grok` for your client. macOS and Linux use Bash, curl and tar. Follow local execution policy in Windows PowerShell. Inspect the [Bash installer](https://jue.zenheart.site/install.sh) or [PowerShell installer](https://jue.zenheart.site/install.ps1) first.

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

## Install in just one project

In an existing npm project install the base preset alone. Review the plan and remove `--dry-run` to apply.

```bash
npm install -D jue-preset-base@3.2.0
npx jue apply --base-skills --adapter codex --dry-run
```
