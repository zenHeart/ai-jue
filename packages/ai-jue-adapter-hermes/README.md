# ai-jue-adapter-hermes

Hermes Adapter for generating workspace and skill-plugin Artifacts from the
Canonical DSL. Workspace writes accept Hermes-only scheduled jobs through
`tools.hermes.cron` and map them to `cron/jobs.json`.

The user-facing Hermes contract is documented in
[`packages/docs/agents/hermes.md`](../docs/agents/hermes.md). The implementation
status and delivery scope are tracked in the
[`Delivery Plan`](../docs/developer/delivery-plan.md).
