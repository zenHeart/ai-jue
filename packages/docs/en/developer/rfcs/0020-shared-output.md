# RFC-0020 · Preserving an up-to-date file shared by several targets

> **Proposed** · 2026-12-22 · [Related issue](https://github.com/zenHeart/ai-jue/issues/44)

## Decision

Two Agents share a handoff note. It already meets one target’s requirements and another wants to change it. A joint preview should identify both targets and the relative path and preserve the file. Align the requirements or use separate workspaces before writing.

## Background and reproduction

Install `ai-jue@3.1.14` in an empty project. Save the following as `provider/index.cjs` with the adjacent `package.json`. Use a temporary home and leave the original workspace intact.

```js
const { defineExtension, managedMarkdownFile, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core")
const file = managedMarkdownFile({ filePath: root => require("node:path").join(root, "shared.md") })
const adapter = (id, text) => ({
  id,
  metadata: { defaultArtifact: "project", artifacts: [{ id: "project" }] },
  capabilities: Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(key => [key, "supported"])),
  read: async () => ({}),
  write: async (_, { artifactRoot }) => file.write(artifactRoot, text, id),
  confirm: async () => ({ target: id, status: "unconfirmed" })
})
exports.default = defineExtension({ adapters: [adapter("team-a", "a"), adapter("team-b", "b")] })
```

**`provider/package.json`**

```json
{"name":"team-provider","version":"1.0.0","main":"index.cjs","peerDependencies":{"ai-jue-core":"^3.0.0"}}
```

**`jue.config.js`**

```js
module.exports = { extensions: ["./provider"] }
```

```bash
npx jue apply --adapter team-a
npx jue apply --adapter team-a --adapter team-b --dry-run
npx jue apply --adapter team-a --adapter team-b --check
npx jue apply --adapter team-a --adapter team-b
npx jue apply --adapter team-a --adapter team-b
npx jue apply --adapter team-a --adapter team-b --check
```

The six exit codes are `0 0 3 0 0 3`. Steps four and five change the managed block in `shared.md` from `a` to `b` and back to `a`. Give the second Adapter the same text `a` and repeat in another empty project. All six commands exit 0 and the contents stay stable.

The mapping factory returns an empty array when the output already matches. The host then sees only the other target’s change. The [project instructions fix](https://github.com/zenHeart/ai-jue/pull/111) can use the existing `readsProjectInstructions` declaration for root instructions. General paths lack equivalent evidence.

## Proposed contract

1. During the existing `write` call, let an Adapter report relative file paths that need to remain unchanged. Shared mapping factories could do this when comparing content. Custom mappings could use the same entry point. The host binds each report to the calling Adapter, target root and scope, validates the path and computes the digest from actual contents. Limit this information to the current operation and reuse the [Artifact](../../architecture/index.md) comparison and execution logic.
2. Start with shared whole files and a single Markdown managed block. Combine identical requirements and preserve each target’s checks. If another target would change or delete content that must stay in place, stop before writing targets, locks or local state. Report only target names and relative paths. Preview, check and apply all exit 1. Preserve the current state pending resolution.
3. Recheck contents before execution. Keep existing drift checks and rollback during execution. A request to preserve a file grants no authority to change, delete or take it over. Personal sources retain the [RFC-0010](0010-shared-assets-and-runtime.md) authorization rules.
4. Older Extensions can keep returning change arrays. Report verification limits where preservation evidence is unavailable. Disjoint fields in shared JSON need a separate decision because whole-file comparisons can block independent edits.

## Trade-offs and acceptance

- An empty result can mean that the file is correct or that it is irrelevant. Path-specific metadata would require repeating declarations for each new Adapter and dynamic directory. Applying to a copy and invoking all Extensions again adds work proportional to directory size and repeats Extension execution.
- Test the two targets above, reverse their order and add an unrelated third target. Cover a fresh start, one satisfied target, agreement, unrelated files, deletion, manual edits, out-of-root paths, different scopes and mixed Extension versions. On conflict compare every target, lock and local state byte for byte. On agreement verify one write, a stable second apply and separate target confirmations.
- To roll back, restore matching CLI, Core, Extension versions and configuration. Verify originals in separate workspaces. Earlier versions still exhibit alternating writes.

**For review**　Should the current write context accept requests to preserve unchanged files? When an older Extension lacks evidence, should Jue disclose the verification limit or require isolated workspaces before applying?
