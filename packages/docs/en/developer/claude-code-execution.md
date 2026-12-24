# Claude Code execution runbook

Run the candidate checks in the [delivery plan](delivery-plan.md). Use one target and a synthetic fixture per check. Repeat affected Adapter round trips and native checks after a shared contract change.

## Read back a user skill

1. Generate a synthetic skill in an isolated home. Put a random marker in an attachment. Mention only its location in the prompt and skill body.
2. Start a fresh session in a different directory. Confirm the skill list, invoke the skill explicitly and ask for the attachment content alone. Check the invocation event, resolved path and exact response.
3. Record discovery, invocation and marker match separately. Mark restricted tools or unavailable services as unverified. Retain sanitized outcomes only.

### Isolating native inventory checks

On Windows, compare the fixture home with the operating system account profile first. [Codex 0.179.0](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/ext/skills/src/host_roots.rs#L149-L166) resolves `.agents/skills` through [dirs 6.0](https://docs.rs/dirs/6.0.0/dirs/fn.home_dir.html) (checked 2026-12-21). Overriding only `HOME` and `USERPROFILE` can send Node and Codex to different directories. The inventory check stops before starting a client if the profiles differ. Prepare synthetic fixtures under the system profile of a dedicated test account and run the inventory check from a separate empty directory. Record project and user discovery separately.

On macOS, use a dedicated test account for Claude. If initialization times out, record whether a list response arrived and check that the probe processes exited. Leave discovery unverified if a system keychain operation blocks startup. Record discovery through explicitly added directories separately and verify automatic user discovery with the default search roots.

On macOS and Linux, each inventory probe runs in its own process group. The script stops remaining helpers in that group after a valid reply or a timeout. Check that the fixture directory is idle before removing it. If cleanup reports a permission error during exit, the probe waits briefly for the CLI to close and checks the process group again. Only a missing group clears the cleanup error. A malformed reply still fails the probe.

On Windows, the native inventory uses fixtures under `JUE_NATIVE_HOME`, `HOME`, `USERPROFILE`, or the system user profile. Do not redirect only `HOME` and `USERPROFILE` while placing fixtures in an unrelated temporary directory. Prepare synthetic fixtures under the current user profile, then run `scripts/verify-personal-skill.js` by absolute path from an empty directory. Keep the regular sync test and remove only the fixtures created for this run afterward.

Preserve `PATH`, `SystemRoot`, `ComSpec` and `PATHEXT` for command resolution in Windows child processes. When testing constrained PowerShell, check the language mode, child exit code and expected output separately. Record the native Codex sandbox result independently.

### Fixed inventory fixture

Place the following `SKILL.md` in both `.agents/skills/review/` and `.claude/skills/review/` under the test profile. In each directory, write exactly `test marker` to `references/check.md` without a trailing newline. If the name is taken, preserve the existing files and use a clean test environment.

```md
---
description: Review fixture
name: review
---

version one
```

The script checks both skill bodies and attachments before starting either client. It stops if `.claude/commands/review.md` exists. Codex must list the enabled user skill at the expected path with the fixture description. Claude Code initialization must return exactly one `review` entry with source `user` and the matching description. Verify invocation separately with a random attachment as described above.

## Claude native verification

Claude Adapter completion evidence must come from an isolated temporary
project. Run the target's official static validation before deterministic
non-interactive validation:

```bash
claude plugin validate <generated-plugin>
claude --bare -p "<deterministic fixture task>" \
  --plugin-dir <generated-plugin> \
  --output-format stream-json \
  --verbose \
  --allowedTools "<minimum tools>"
```

The test harness must parse `system/init` and prove:

- the generated Plugin appears in `plugins`;
- `plugin_errors` is empty;
- visible tools, MCP servers, and Plugin inventory match the fixture;
- the final `result` succeeds and proves at least one generated capability was
  discovered or invoked.

When settings, MCP servers, or custom agents are required, load them explicitly
with `--settings`, `--mcp-config`, or `--agents`. Fixtures do not depend on a
user directory, auto memory, or existing machine configuration. Permissions use
the smallest `--allowedTools` set needed by the test.

## Handoff contract

Every task output contains:

```text
task_id
status
owned_paths
official_evidence
fixture_cases
changes
commands_run
logical_results
native_results
security_results
remaining_risks
next_ready_task
```

`status` is one of `done`/`blocked`/`ready`/`in_progress`. `changes` lists the
actual file paths touched (not a description of the output). `security_results`
records the outcome of any sensitive-reference/credential check — even when a
task doesn't touch that surface, write "not applicable" explicitly rather than
omitting the field. `next_ready_task` is the next `ready` task ID per the
Delivery Plan's dependency graph, for handoff.

The Lead accepts only evidence reproducible from a clean worktree. Unit tests
and schema checks prove logical facts; official validate, inventory, headless,
or real reads prove runtime facts. If either class is missing, the task remains
`blocked`; a prose summary is not a substitute.
