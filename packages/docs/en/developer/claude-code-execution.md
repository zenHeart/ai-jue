# Claude Code execution runbook

Run the candidate checks in the [delivery plan](delivery-plan.md). Use one target and a synthetic fixture per check. Repeat affected Adapter round trips and native checks after a shared contract change.

## Read back a user skill

1. Generate a synthetic skill in an isolated home. Put a random marker in an attachment. Mention only its location in the prompt and skill body.
2. Start a fresh session in a different directory. Confirm the skill list, invoke the skill explicitly and ask for the attachment content alone. Check the invocation event, resolved path and exact response.
3. Record discovery, invocation and marker match separately. Mark restricted tools or unavailable services as unverified. Retain sanitized outcomes only.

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
