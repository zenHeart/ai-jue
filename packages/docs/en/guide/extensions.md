# Extending Jue

Use an Extension as the common entry point for a new Agent, Artifact form, or
reusable Capability mapping. Users install an ordinary npm package and
reference it in project config.

```bash
npm install -D ai-jue-adapter-openclaw
```

```js
export default {
  extensions: ["ai-jue-adapter-openclaw"],
  targets: { openclaw: { artifact: "workspace" } },
};
```

1. Create an npm package and use `exports` for the entrypoint.
2. Declare consumer compatibility in `peerDependencies` and repeat the same
   bounded version in `devDependencies` for local builds. Keep `ai-jue-core`
   out of runtime `dependencies`.
3. Implement `read`, `write`, and `confirm` for one or more Adapters.
4. Declare Agent identity, aliases, Artifact kinds, the default Artifact,
   discovery hints, Capability support levels, and confirmation paths through
   Adapter metadata. The CLI and Core consume this metadata as the single
   source for target and Artifact selection.
5. When an Extension adds a Capability, register its namespaced schema, source
   loader, merge strategy, and Adapter mapping through the Canonical DSL and
   `ArtifactChange` contracts.
6. Export `defineExtension({ adapters: [...] })`.
7. Test Capability mapping, round trips, idempotency, field preservation,
   permissions, and native confirmation.
8. Update the Agent support profile and implementation status.

Agent Plugins and Bundles are Artifact changes returned by the Adapter.
Core authorizes and executes those changes; Extensions do not duplicate write,
transaction, or permission logic.

Installation and trust are separate steps: install the npm package, then declare
it in `extensions`. `targets` selects the target and Artifact; it does not replace
the trust declaration.

One Extension may contain multiple Adapters. Aggregate Plugins and Bundles use
Adapter-declared Artifact strategies to compose Capabilities and do not depend
on another concrete Agent Adapter package.

ai-jue uses the same mechanism for itself. `jue-preset-internal` supplies
governance, command, test, and documentation assets. Project configuration
passes through the Canonical DSL, then Extensions and Adapters generate the
development Artifacts. Adding a target does not require a target table in Core
or the CLI. See the [extensibility audit](../developer/implementation-status.md#extensibility-audit)
for current gaps and completion criteria.

See the [Adapter standard](../architecture/adapter-standardization.md),
[Extension API](../reference/extension-api.md).
