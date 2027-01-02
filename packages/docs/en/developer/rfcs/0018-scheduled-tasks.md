# RFC-0018 · Portable scheduled task templates

> Proposed · Pending review. The example is a design sketch and is not runnable today.

## Context and goals

“Every Monday through Friday at 09:00 Shanghai time, summarize the handoff checklist as a local draft. Before moving to another computer, show me where and when it would run.”

Share the work and the timing. Check the next run, execution location, permissions and destination before introducing a second device. Start with daily and weekly prompts in fresh isolated sessions. Sharing and preview do not register tasks. Session timers, arbitrary scripts, paid cloud execution, external delivery and cross-device leader election are out of scope. Background receipt of personal skills stays separate.

## Target differences

Public documentation and tagged source checked on 2026-12-22. Native execution remains unverified.

| Target and evidence | Check before conversion |
| --- | --- |
| [Codex](https://learn.chatgpt.com/docs/automations?surface=app) | Desktop standalone tasks use RRULE with a local folder or worktree. In-thread tasks keep context. CLI, IDE and Web have different surfaces. |
| [Claude Code](https://code.claude.com/docs/en/scheduled-tasks) · [Desktop](https://code.claude.com/docs/en/desktop-scheduled-tasks) · [Cloud](https://code.claude.com/docs/en/routines) | Session loops use local cron and expire. Desktop tasks can catch up. Bare cloud cron uses UTC. A Desktop SKILL.md carries prompt content only. |
| [OpenClaw](https://github.com/openclaw/openclaw/blob/v2026.12.16/docs/automation/cron-jobs/schedules.md) · [Gateway](https://github.com/openclaw/openclaw/blob/v2026.12.16/packages/gateway-protocol/src/schema/cron.ts#L591-L663) · [CLI](https://github.com/openclaw/openclaw/blob/v2026.12.16/docs/cli/cron.md) | v2026.12.16 offers at, every and cron. Scope declarationKey to the caller and check revision on update. Disabling delivery leaves message tools separate. |
| [Hermes](https://hermesagent.com/docs/user-guide/features/cron) · [v1.0.8](https://github.com/NousResearch/hermes-agent/blob/v1.0.8/cron/job_definition.py#L86-L144) | Distribution uses a jobs array. Imports match IDs, pause new tasks and preserve local state. The internal importer has no verified stable contract. |
| [Antigravity](https://antigravity.google/docs/sidecars/) · [App](https://antigravity.google/docs/commands/automation/) · [CLI](https://antigravity.google/docs/commands/schedule/) | App schedule sidecars can carry CRON_TZ and a new conversation command. Handle CLI timers separately and reject arbitrary commands. |
| [Grok Build CLI](https://docs.grok.com/build/features/background-tasks) · [Cloud](https://docs.grok.com/build/agents-window/cloud-agent/api/endpoints) | Loops can start immediately. Cloud workflow.triggers can mix events and cron. Time zone remains unverified. |
| [WorkBuddy](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Automation-Guide) | The form distinguishes local, project and cloud tasks. Check recurrence, expiry, permissions and notifications. Public write API unverified. |
| [VS Code](https://code.visualstudio.com/docs/agents/reference/agent-plugin-reference#_automations-in-plugins) · [Import](https://code.visualstudio.com/docs/agents/run/automations#_share-an-automation) · [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/create-automations) | Local .automation.md uses frontmatter and prompt text. Cron export accepts local time only. Import rebinds the environment and defaults to disabled. Cloud use requires repository policy and identity. |

## Alternatives and proposed decision

- An event hook loses recurrence, time zone and pause semantics. A skill describes how to do the work and carries no trigger by itself.
- Copying entire native jobs risks transferring identity, sessions and history. Adding a built-in type would expand every Adapter contract.
- **Recommendation** — use an [RFC-0008](0008-extension-owned-capability-registry.md) namespaced capability with existing preset references. Authors choose days and a time. Adapters handle cron or RRULE. Start with offline round trips for Hermes distribution files and isolated OpenClaw tasks. Reconsider a built-in type after a second target proves the same semantics. Conversions belong to participating adapters. Registering a type alone adds no mapping to an existing adapter.

## Proposed contract

The consuming project explicitly selects the Extension that would provide the proposed `team/scheduled-task` type. Weekdays below mean Monday through Friday without a holiday calendar.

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

- The key `handoff` is a stable ID. The display name can change. Require a nonempty name and body, unique days MO through SU (all seven for daily), 24-hour HH:mm and an explicit IANA zone. Following the device clock requires a separate choice. Stop on conflicting definitions, unknown fields or conversion loss. Report differences and preserve both originals.
- **Discover** only selected templates. Report the surface, version, time basis, expiry, catch-up, jitter and dependencies. For local-only sources ask whether the schedule follows the device. Keep unknown commands, session references, recipients and grants out of the prompt.
- **Compose and adapt** whole items. Compare the next three occurrences, location, working directory, session model, required tools, expected calls and result destination. If gaps, repeated wall times, missed runs or expiry differ or remain unknown, keep the template and report a blocker. A fixed offset cannot replace a region.
- **Sync** reviewed templates only. Bind working directories, native IDs, accounts, models, permissions, history and activation locally. Download, preview, check, update and rollback never start tasks. Warn about another active device and prevent automatic transfer when its state is unknown.

### Preview example

As of 2026-12-20, Shanghai 09:00 on December 21, 22 and 23 corresponds to New York 20:00 on December 20, 21 and 22, Sunday through Tuesday. A local-only target should explain that New York time cannot preserve the Shanghai schedule and offer a template only. Show dates and zones first, with native expressions available for inspection.

## Safety, compatibility and migration

Keep the existing [RFC-0007](0007-hermes-cron-capability.md) `tools.hermes.cron` path. Test Jue’s ID-keyed object separately from the jobs array in Hermes v1.0.8 distribution examples. Never overwrite a live job store or inspect private databases. For unknown versions, return a migration report only.

Follow [RFC-0010](0010-shared-assets-and-runtime.md) ownership rules. Stage one produces reviewable files only. Any future native registration requires separate permission, atomic paused creation and read-back of ID and state. Check source, stable ID, target instance and revision. Reject name-based adoption and stale revisions. Changes to an active task produce a draft. Preserve existing jobs and state. Rollback restores a template revision. Confirm disabling, removal and resumption separately.

## Acceptance and open questions

1. Use a fixed clock for month boundaries, date shifts, daylight saving transitions, Sunday, missing zones, offline time and expiry. Compare the prompt, time and next three runs after two format round trips. Explain all losses.
2. Verify zero writes on preview and check, repeat imports without changes and original preservation on conflicts, concurrency, replay or partial failure. Tests must not start a model, connector or scheduler.
3. Evaluate file generation, paused native import, one authorized run, result read-back and pause independently. Only offline contracts and files are required in stage one. Native tests require a separately approved isolated environment.

Review the template-only scope, explicit regional zones, daily and weekly subset and Hermes/OpenClaw pairing. Device-local time, one-off or interval schedules, registration and cross-device takeover remain open.
