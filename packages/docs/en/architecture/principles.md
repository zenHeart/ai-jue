# Architecture principles

**Define once. Adapt everywhere.** A skill refined in one Agent should remain useful across projects, Agents and devices. Design for that journey by minimizing commands to learn, copies to maintain and decisions to repeat.

Use these eight principles to evaluate RFCs, implementations and release evidence. See [implementation status](../developer/implementation-status.md) for version-specific behavior.

## Eight principles

| Principle | Meaning | Review question |
| --- | --- | --- |
| Standards first | Prefer existing mechanisms such as Agent Skills, AGENTS.md, MCP, npm and Git. | What gap justifies a new file, field or protocol? |
| Zero configuration to start | Discover and use compatible assets directly. Let users describe a task and make choices when composing assets or expanding scope. | Can a project with a standard skill start with zero handwritten configuration? |
| Single source of truth | Give each asset one maintenance location. Keep its body and attachments together and make outputs reproducible. | Which checklist should the user edit for the next update? |
| One capability representation | Normalize portable assets into the Canonical DSL, the common representation independent of any target Agent. | Do equivalent inputs from different Agents preserve their meaning while keeping private fields separate? |
| Declarative composition | Combine local, remote, team and project assets using declared order and explicit override rules. | Can users trace each effective field to its source and explain why it won? |
| Minimal adaptation | Reuse what the target already understands. Compute changes only for targets that need them. | Which files stay untouched when adding an Agent or repeating a run? |
| Safe, reversible changes | Respect existing assets, permissions, ownership and history. Preview effects, preserve both sides of a conflict and support recovery. | How can users keep their own version after a collision, edit, revoked permission or interruption? |
| Verifiable reuse | Require actual discovery and invocation by the target Agent. | Can a fresh session independently invoke the skill and read the expected attachment? |

## Reusing a skill across Agents

A user wants another Agent to run the project's review checklist. Locate the existing skill first. Choose a maintenance location when the user wants to keep the skill or combine it with other sources.

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 14, "rankSpacing": 36, "padding": 8}}}%%
flowchart TD
    A["Discover assets"] --> B{"Save or combine?"}
    B -->|Trial| C["Use source"]
    B -->|Save| D["Compose"]
    C --> E{"Ready to use?"}
    D --> E
    E -->|Yes| F["Reuse"]
    E -->|Adapt| G["Preview and approve"]
    F --> H["Invoke and check the file"]
    G --> H
```

For same-name skills from independent sources, compare bodies and attachments and let the user keep, rename or merge them. Only declared overrides establish automatic precedence. Explain any loss of essential meaning before writing. Mark invocation as unconfirmed when evidence is missing.

## Applying the principles

- **Separate assets from runtime state.** Shared sources suffice to rebuild on another device. Keep permissions, caches and write records local. If records disappear, preserve files and verify ownership again. See [asset management principles](./asset-principles.md).
- **Read on demand and update incrementally.** Discover metadata first. Read bodies and attachments after selection. Follow dependencies to identify affected targets. Verify the read scope of one independent change with file access records.
- **Keep shared semantics in Core and target differences in Adapters.** Core validates, composes and executes authorized changes. Register a new Agent's Adapter through an Extension. Skills and CLI commands share one execution path. See [the six concepts](./index.md).
- **Test changes on Jue itself.** Load Jue's governance assets through the same mechanism from a clean checkout. Replace internal implementations together with callers, examples and tests, removing obsolete branches. Document the impact, recovery path and acceptance criteria for breaking public changes in an RFC. See [extensibility and self-hosting](./extensibility.md).

Start a review by identifying the step the change saves users. Supply a reproducible scenario and evidence from the target Agent. When permissions or ownership are at stake, prioritize the user's originals and control over them.
