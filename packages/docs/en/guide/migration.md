# Cross-Agent Migration

This page is for projects with existing Agent configuration. It extracts portable
content into a Canonical source, then generates target-native Artifacts. Every
migration is previewed before writes.

## 1. Extract from the current Agent

Using Claude Code as the example:

```bash
npx jue init --from claude --dry-run --yes
npx jue init --from claude --yes
npx jue inspect --diagnostics
```

The preview lists sources, `.ai/` targets, conflicts, and exclusions. Keep
credentials, sessions, caches, absolute paths, and Agent-private state out of
reusable assets. Exclude content that cannot be safely cleaned and explain why.

## 2. Adapt to a new Agent

Install the target Adapter, add it to the config, and preview:

```bash
npm install -D ai-jue-adapter-codex
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

You can also read directly from the source Adapter without creating config first:

```bash
npx jue apply --from claude --adapter codex --dry-run
npx jue apply --from claude --adapter codex
```

`--from` cannot be combined with `--frozen`.

## 3. Handle capability differences

See [Agent support profiles](../agents/) for each Adapter's scope. The preview
must show whether each capability is portable, transformed, degraded,
unsupported, or blocked.

A static `unsupported` capability fails the whole run by default. After reviewing
the impact, skip explicitly:

```bash
npx jue apply --all --skip-unsupported
```

Skipped capability names and counts appear as structured warnings; all other
errors still fail. Set `targets.<adapter>.onUnsupported: "skip"` to choose the
same policy for one target by default.

## 4. Migration boundaries

- Public content belongs in `.ai/`, a Preset, or project config.
- Target-private content stays under `tools.<target>`; it is not a general
  Capability.
- Runtime code, permissions, and target-specific settings are preserved,
  degraded, or blocked rather than executed directly in another Agent.
- Show name collisions before writing; never overwrite silently.

## 5. Completion criteria

1. Canonical validation passes.
2. Actual writes match the preview.
3. No degradation or loss is unexplained.
4. The target Agent can parse the generated Artifact.
5. A native read or confirmation path can see the expected capability.
6. No credential, personal information, or user-level state is exposed.
