# ai-jue

[简体中文](README.md) · English

**Define once. Reuse what works across projects, Agents and devices.**

You and Claude Code turned a production incident into a review checklist. Next week you switch to Codex. How do you bring the checklist along? When a teammate adds a check in another project, which copy should you update?

ai-jue keeps the method and its attachments together. Pick one source to maintain and adapt it for each Agent. Start with [a prompt](#common-scenarios) or [take an existing skill to Codex](#bring-a-review-checklist-to-codex).

## Why the name ai-jue (AI 诀)?

The Chinese word **诀 (jué)** captures three ways to pass on practical knowledge.

- **Mnemonic (口诀)**. A short rule makes a complex task easy to remember. Reproduce the bug, fix it, then add a regression test.
- **Secret recipe (秘诀)**. An experienced developer knows what to ask an Agent in a particular domain. In a payments review, start by looking for paths that could charge a customer twice.
- **Knack (诀窍)**. One detail can change the outcome. Replay a request with the same order ID and count the actual charges.

The name **ai-jue** reflects the idea of an **AI experience filter**. Out of all the attempts in a conversation, keep the method you can explain, verify and use again.

## Why ai-jue?

- **Fragmented configuration**. The same convention appears in `CLAUDE.md`, `AGENTS.md` and several skill directories. Find its source, share compatible files directly and preview any conversion before writing.
- **Fragmented experience**. A useful prompt lives in a chat and its checklist lives in a notebook. Put the steps in `SKILL.md`, keep the checklist alongside it in `references/` and review them together. Teams can distribute proven practices as presets. Each project maintains its own differences.

**Our ambition is to do for AI-assisted development what ESLint did for code conventions.** Turn hard-won experience into reusable standards that new teammates can adopt, changes they can review and results they can verify.

## Common scenarios

Try a prompt in your current Agent. Once the result is useful, choose what to keep for next time.

| Scenario | Prompt to copy | What you get first | What to reuse |
| --- | --- | --- | --- |
| Implement a feature | Add [feature]. Show the affected scope and verification plan, then wait for my confirmation. | Minimal plan, file list and verification commands | A team checklist for planning changes |
| Fix a defect | Reproduce [steps], find the root cause, make the smallest fix and add a regression test. | Reproduction evidence, root cause and scope of the fix | A sanitized fixture and regression steps |
| Review code | Review the current changes by severity. Give a file, line and evidence for each finding. | Prioritized findings | A review skill and its checklist |
| Understand a project | Trace a user request through the main data flow. Identify entry points and risks. | A traceable flow and key files | A sequence of questions for onboarding |

## Quick start

### Bring a review checklist to Codex

Start in an npm project where `.claude/skills/review/SKILL.md` asks the Agent to read `references/check.md`. In an empty project, [create these two sample files](https://jue.zenheart.site/en/guide/getting-started.html).

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

Review the entire preview. The sample adds only the skill and checklist under `.agents/skills/review/`. An existing project may also contain rules, scripts or MCP settings. Once you agree with the scope, run both commands.

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

Exit code 0 from `--check` means the files match. Start a fresh Codex session, select `$review` and ask it to read the test marker from the checklist. Compare the response with the original. If the skill is missing, [check the path the Agent loaded](https://jue.zenheart.site/en/guide/agent-quickstarts.html). Keep editing the Claude Code source for this workflow.

### Ask an Agent to install Jue and find skills

Before upgrading from 2.x to 3.x, back up originals and stop previous sync jobs. Paste the following into Codex, Claude Code or Grok Build.

```text
Install Jue and the jue skill for my user account and the current Agent. Identify the OS and whether this is Codex, Claude Code or Grok Build. Inspect the installer. Proceed only if both it and npm provide 3.1.5.
On macOS or Linux use https://jue.zenheart.site/install.sh with codex, claude or grok and en. On Windows use https://jue.zenheart.site/install.ps1 with -Agent codex, -Agent claude or -Agent grok and -Lang en.
Install missing user-level Node.js and npm and add jue to PATH. Preserve project files and existing skills. Show same-name differences first. Verify jue --version, the current Agent’s jue/SKILL.md and all six files under references/. If the sandbox blocks a write, request permission for this installer only. If unavailable, tell me what is missing and give me the matching terminal command. Continue only after verification.
Return here, run jue inspect --assets and suggest one reusable skill and a check. If none fits, ask for a demonstration. Ask before reading history, adding another Agent, installing system tools, publishing or enabling background sync.
```

Open a fresh session. Select `$jue` in Codex, enter `/jue` in Claude Code or ask Grok Build to use the jue skill. Try one request at a time.

- Find one reusable skill in this project. Show me its source and attachments.
- Capture review and its checklist for this project. Compare duplicates first.
- Use our team checklist with my project instructions. Preview it for Codex.
- Take review to my other computer. Show which files will leave this device.

Verify by asking a new session to read a harmless line from the attachment. Check it against the source.

## From personal experience to team practice

1. [Find the originals and attachments](https://jue.zenheart.site/en/guide/discover-assets.html). Test a new method on a non-sensitive example.
2. To maintain the skill in the project, [capture it](https://jue.zenheart.site/en/guide/migration.html) before generating a copy. Commit the originals in `.agents/skills/` for team review.
3. When several projects need the same method, [create a preset](https://jue.zenheart.site/en/guide/creating-a-preset.html). Use `jue.config.js` to [combine team conventions and project checks](https://jue.zenheart.site/en/guide/presets.html).
4. [Reuse personal skills across projects](https://jue.zenheart.site/en/guide/user-scope-and-reuse.html). Before switching computers, [review the sync scope](https://jue.zenheart.site/en/guide/cross-device-sync.html) and verify the attachment in a fresh session on the other device.

[Install](https://jue.zenheart.site/en/guide/start-with-a-prompt.html) · [Compose](https://jue.zenheart.site/en/guide/presets.html) · [Sync](https://jue.zenheart.site/en/guide/cross-device-sync.html) · [Presets](https://jue.zenheart.site/en/ecosystem/presets.html) · [Plugins](https://jue.zenheart.site/en/ecosystem/plugins.html) · [Developer](DEVELOPER.md) · [MIT](LICENSE)
