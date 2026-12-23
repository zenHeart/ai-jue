# ai-jue

[简体中文](README.md) · English

**Define once. Reuse what works across projects, Agents and devices.**

You used Claude Code to investigate duplicate payments and saved a checklist. Next week you switch to Codex. Can it use that checklist? When a teammate adds a check for retries, which copy should you update?

Discover the Agent capabilities you already use, compose a [team preset](https://jue.zenheart.site/en/guide/creating-a-preset.html) and let adapters generate native files. Maintain project context, rules, commands, skills, subagents, hooks and MCP settings together. Teams sync changes through project and preset versions. Personal capabilities can also sync across devices.

A skill is one kind of callable workflow asset. Project context, rules, commands, subagents, hooks and MCP connections can also be discovered, composed, adapted and verified independently. A Preset composes and versions them. An Adapter maps the same capability set to a target Agent's native artifacts.

The built-in Adapters cover Claude Code, Codex, Antigravity / Agy, WorkBuddy, OpenClaw and Hermes. Grok Build uses the shared skill directory. Confirm native invocation separately using its support profile.

[Try it with two sample files](#bring-a-review-checklist-to-codex) or [start with a problem you have](#common-scenarios).

You can try the collaboration pattern before installing anything:

```text
You are my engineering collaborator. Read the current project, restate my goal, then give me a minimal plan, affected scope, and verification approach. After I confirm the direction, implement in small steps, preserve existing behavior, and report only checks that actually ran.

My task is: [describe the task]
```

## Why the name ai-jue (AI 诀)?

The Chinese word **诀 (jué)** captures three ways to pass on practical knowledge.

- **Mnemonic (口诀)**. A short rule makes a complex task easy to remember. A payment checklist might say “One order, many requests, one charge.”
- **Secret recipe (秘诀)**. An experienced developer knows what to ask an Agent in a particular domain. In a payments review, start by looking for paths that could charge a customer twice.
- **Knack (诀窍)**. One detail can change the outcome. Replay a request with the same order ID and count the actual charges.

The name **ai-jue** reflects the idea of an **AI experience filter**. Out of all the attempts in a conversation, keep the method you can explain, verify and use again.

## Why ai-jue?

- **Fragmented configuration**. The same convention appears in `CLAUDE.md`, `AGENTS.md` and several skill directories. Find its source, share compatible files directly and preview any conversion before writing.
- **Fragmented experience**. A useful prompt lives in a chat and its checklist lives in a notebook. Put the steps in `SKILL.md`, keep the checklist alongside it in `references/` and review them together. Teams can distribute proven practices as presets. Each project maintains its own differences.

**Our ambition is to do for AI-assisted development what ESLint did for code conventions.** Turn hard-won experience into reusable standards that new teammates can adopt, changes they can review and results they can verify.

## Common scenarios

[Install Jue](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) and open a fresh session. Select `$jue` in Codex, enter `/jue` in Claude Code or ask Grok Build to use the `jue` skill. Pick the request that fits, then decide which capability asset should keep the result.

### Solve one problem first

These requests produce an executable plan and evidence first. Once the method is worth repeating, save it as project context, a rule, command, skill or another capability.

| Scenario | Prompt to copy | What you get first | A useful asset to keep |
| --- | --- | --- | --- |
| Implement a feature | Add [feature]. Show the affected scope and verification plan, then wait for my confirmation. | Minimal plan, file list and verification commands | Project context, rule or command |
| Fix a defect | Reproduce [steps], find the root cause, make the smallest fix and add a regression test. | Reproduction evidence, root cause and fix scope | Skill with sanitized attachments |
| Review code | Review the current changes by severity. Give a file, line and evidence for each finding. | Prioritized findings | Rule, skill and review references |
| Understand a project | Trace the main flow from the user request through the data flow. Identify entry points and risks. | Traceable flow and key files | Project context or review Agent |

| What keeps happening? | Ask Jue | What to check |
| --- | --- | --- |
| [I keep explaining the same fix](https://jue.zenheart.site/en/guide/discover-assets.html) | Turn the duplicate payment checks we just verified into a skill draft with a sanitized test case. Show me before saving. | Can someone repeat the check with the same order ID and count the charges? |
| [I switched from Claude Code to Codex](https://jue.zenheart.site/en/guide/getting-started.html) | Keep the Claude original. Preview what Codex would receive, including the review checklist. | Check every proposed file. After applying, have a new Codex session read the checklist. |
| [My team wants to maintain the skill in the project](https://jue.zenheart.site/en/guide/migration.html) | Preview capturing just Claude’s review skill and its attachments. Compare any existing copy first. | Check for conflicts before choosing the project copy as the original. |
| [I copy the same skill into every project](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html) | Preview adding this project’s review skill to my Claude Code user directory. | After applying, open an unrelated project and check the loaded path and attachment. |
| [Two Agents share a handoff process](https://jue.zenheart.site/en/guide/local-preset-development.html) | Preview our rules, commands and tool connections in Claude Code and Codex. Flag differences. | Look for a separate Claude rule and a rule in Codex AGENTS.md. Identify connections that need separate setup. |
| [One project needs an extra check](https://jue.zenheart.site/en/guide/presets.html) | Keep the team preset’s checklist and add a retry check for this project. Preview it for Codex. | Check that both the team attachment and the local instruction are present. |
| [I need my skills on another computer](https://jue.zenheart.site/en/guide/cross-device-sync.html) | List the review files that would leave this device. Stop before publishing. | Review the list first. After an approved transfer, compare the attachment on the second device. |

### What Jue can save and adapt

| What keeps recurring? | Keep it as | Check this result |
| --- | --- | --- |
| Every session needs the project boundaries first | Project context (`AGENTS.md`, `CLAUDE.md` and similar files) | A fresh session reads the project requirements |
| Constraints every change must follow | Rules (`rules/`) | The target rule path or a visible degradation warning |
| A fixed workflow triggered by one phrase | Commands (`commands/`) | The trigger and generated output |
| Repeatable steps and checklists | Skills (`skills/`) and attachments | Body, `references/` and source identity |
| A task that needs an independent reviewer | Subagents (`agents/`) | Role entry point and read-only boundary |
| An automatic action on a session or tool event | Hooks (`hooks/`) | Event, script risk and target configuration |
| An external service an Agent can call | MCP (`mcp`) | Service address, permissions and local credential boundary |
| A team combination of several capabilities | Preset | Dependency versions, composition and target differences |
| A new Agent or capability integration | Extension and Adapter | Read/write round trip, Artifact diff and native confirmation |

## Quick start

### Bring a review checklist to Codex

Start with [two sample files in an empty npm project](https://jue.zenheart.site/en/guide/getting-started.html). The sample `review` skill reads a marker from `.claude/skills/review/references/check.md`. Use it to check that the attachment reaches Codex.

This path reads the Claude Code project and keeps Claude as the source. To maintain just one skill in the project, [capture it before generating a copy](https://jue.zenheart.site/en/guide/migration.html).

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

Review the entire preview. The sample adds only the skill and checklist under `.agents/skills/review/`. An existing project may also contain rules, scripts or MCP settings. Once you agree with the scope, run both commands.

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

A zero exit code from `--check` means the selected files match. In a fresh Codex session choose the project’s `$review` and ask it to read the checklist marker. Expect `test marker`. If it is missing, [check the loaded path](https://jue.zenheart.site/en/guide/agent-quickstarts.html).

**Try a second change.** Replace the marker in the Claude original with `test marker v2`. Repeat the preview. Only `.agents/skills/review/references/check.md` should change. Apply, check and ask a fresh session for the marker again. Once you see the new value, try the same workflow with your own checklist.

### Ask an Agent to install Jue

Before upgrading to 3.2, back up originals and stop previous sync jobs. Paste the following into Codex, Claude Code or Grok Build.

```text
Install Jue and configure the jue entry skill for my user account and the current Agent. Identify the OS and whether this is Codex, Claude Code or Grok Build. Inspect the installer. Proceed only if it and jue-preset-base both provide 3.2.0.
On macOS or Linux use https://jue.zenheart.site/install.sh with codex, claude or grok. On Windows use https://jue.zenheart.site/install.ps1 with -Agent codex, -Agent claude or -Agent grok.
Install missing user-level Node.js and npm and add jue to PATH. Preserve project files and existing skills. Show same-name differences first. Verify jue --version and confirm the installer’s --base-skills verification (--check) passed for the current Agent’s jue/SKILL.md and references/ from the installed base preset. If the sandbox blocks a write, request permission for this installer only. If unavailable, tell me what is missing and give me the matching terminal command. Continue only after verification.
Return here, run jue inspect --assets and list Agent markers and discoverable capabilities. For a whole configuration, ask which Agent to read and which to target, then preview where project context, rules, commands, skills, subagents, hooks and MCP settings go and what is omitted. For one item, suggest a candidate and a check. If none fits, ask for a demonstration. Ask before reading history, adding another Agent, installing system tools, publishing or enabling background sync.
```

Open a fresh session and [choose a task](#common-scenarios).

## From personal experience to team practice

1. [Find the originals and attachments](https://jue.zenheart.site/en/guide/discover-assets.html). Test a new method on a non-sensitive example.
2. To maintain a capability in the project, [capture it](https://jue.zenheart.site/en/guide/migration.html) before generating a copy. Keep the original in the appropriate capability directory for team review.
3. When several projects need the same method, [create a preset](https://jue.zenheart.site/en/guide/creating-a-preset.html). Use `jue.config.js` to [combine team conventions and project checks](https://jue.zenheart.site/en/guide/presets.html).
4. [Reuse personal capabilities across projects](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html). Before switching computers, [review the sync scope](https://jue.zenheart.site/en/guide/cross-device-sync.html) and verify the attachment in a fresh session on the other device.

[Install](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) · [Compose](https://jue.zenheart.site/en/guide/presets.html) · [Sync](https://jue.zenheart.site/en/guide/cross-device-sync.html) · [Presets](https://jue.zenheart.site/en/ecosystem/presets.html) · [Plugins](https://jue.zenheart.site/en/ecosystem/plugins.html) · [Developer](DEVELOPER.md) · [MIT](LICENSE)
