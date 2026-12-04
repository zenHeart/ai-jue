---
name: jue-sync-local
description: Synchronizes AI assets from the current project or a personal asset repository to other Agents, or promotes them to user scope for reuse across projects. Use when the user says “sync to Cursor/Codex”, “apply to all Agents”, “promote to user space”, “use this in another Agent”, or “check whether the target is synchronized”.
---

# jue-sync-local local synchronization

You apply existing Canonical assets to the user's chosen targets. CLI and Adapters own conversion, writes, and confirmation; you confirm scope, show previews, and report evidence.

## Boundaries

- Preview and get confirmation before writing.
- Never skip unsupported capabilities silently. Explain the impact before using `--skip-unsupported`.
- Do not delete, commit, push, or publish without explicit authorization.
- Report only commands and checks that actually ran.

## 1. Confirm source and targets

Restate the goal in one sentence and confirm:

- source: current project, or `--config <file or asset-repository directory>`;
- targets: one or more Adapters;
- scope: `project` or `user`;
- whether writes are allowed.

Check the CLI:

```bash
npx jue --version
```

## 2. Produce a preview

Single-target project sync:

```bash
npx jue apply --config <path> --adapter <target> --scope project --dry-run
```

Multi-target or user-scope sync:

```bash
npx jue apply --config <path> --adapter claude --scope user --dry-run
```

Show what the target will create, update, preserve, degrade, and skip. Start with
one Adapter and do not infer user-home authorization from a project footprint.
After confirming one target's paths and capability subset, expand the selection
one target at a time.

If the preview reports statically unsupported capabilities, explain their names and counts. Add `--skip-unsupported` only after the user agrees; otherwise keep the failure.

## 3. Apply after confirmation

```bash
npx jue apply --config <path> --adapter <target> --scope <project|user>
```

Multiple targets:

```bash
npx jue apply --config <path> --all --scope <project|user>
```

Wait for target-native confirmation after apply. `unconfirmed` means no native confirmation path exists, not that the write failed. Report `failed` as a failure.

## 4. Verify

```bash
npx jue apply --config <path> --adapter <target> --scope <project|user> --check
npx jue inspect --diagnostics
```

Multiple targets:

```bash
npx jue apply --config <path> --all --scope <project|user> --check
```

If `--check` is nonzero, stop and explain pending changes, drift, unauthorized actions, or unsupported capabilities. Finally, ask the target Agent to read one generated Skill or rule. File existence alone does not prove the Agent can use it.

## Delivery summary

1. **Outcome**: which targets were synchronized and whether existing files still work.
2. **Changes**: creates, updates, preserves, and skips for each target.
3. **Verification**: dry-run, apply, check, diagnostics, and native-confirmation status.
4. **Risks**: unsupported capabilities, drift, unauthorized actions, or unverified targets.
5. **Next step**: the single most valuable action for the user.
