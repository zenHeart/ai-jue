---
name: jue-sync-remote
description: Synchronizes reusable AI assets to a personal or team Git repository and restores them on a new device. Use when the user says “sync to my asset repository”, “push to the team repository”, “restore on another computer”, “install these skills on a new machine”, or “check whether frozen assets can be restored”.
---

# jue-sync-remote cross-device synchronization

You manage Git synchronization and new-device restore for reusable assets. ai-jue CLI and Adapters still own conversion, writes, and confirmation.

## Boundaries

- Keep credentials, sessions, caches, `node_modules/`, build outputs, and Agent user-level state out of the asset repository.
- Show the scope and get confirmation before committing, pushing, pulling, or overwriting local files.
- Restore with `--frozen`. Fail on lock or Capability mismatches; never update the lock silently.
- Report only commands and checks that actually ran.

## Bound personal devices

Run `jue inspect --sync --diagnostics`. Preview with `jue apply --sync --dry-run`, then receive with `jue apply --sync`. If approval is required, show the repository, commit and changed files. Pass `--trust-revision` after confirmation. Use `--compare TARGET/NAME` for conflicts, then apply the reviewed incoming version or explicitly publish the local version.

## 1. Confirm direction and repository

Restate the goal in one sentence and confirm:

- push: local asset repository, target remote, and branch;
- restore: asset repository, target directory, and project or user scope;
- whether Git writes and formal apply are allowed.

Check the CLI and repository state:

```bash
npx jue --version
git status --short
git remote -v
```

Never print credentials embedded in remote URLs.

## 2. Check before pushing

Confirm the portable content:

- `.ai/`;
- `ai.config.js` or `ai.config.cjs`;
- `package.json` and its lockfile;
- `ai-jue.lock` when present;
- local Preset source or an explicit version reference.

Exclude runtime caches, sessions, keys, internal paths, build outputs, and Agent user-level state. Check the diff and privacy gate:

```bash
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --adapter claude --scope user --dry-run --frozen
```

If the repository has no privacy script, perform a read-only check for credentials, absolute paths, and internal domains. State clearly that the repository privacy gate did not run; do not claim it passed.

Show the change list, exclusions, and verification results. Run only the user-authorized `git add`, `git commit`, and `git push` after explicit confirmation.

## 3. Restore on a new device

Confirm the repository and target directory first. For an existing clone, update it after user confirmation:

```bash
git pull --ff-only
```

If no clone exists, confirm the target path and clone the user-specified repository. Install dependencies:

```bash
npm ci
```

Generate read-only checks and previews:

```bash
npx jue apply --all --dry-run --frozen
```

For user-scope restore:

```bash
npx jue apply --adapter claude --scope user --dry-run --frozen
```

If `--frozen` fails, stop and report the lock or Capability mismatch. Do not update the lock automatically.

## 4. Apply after confirmation

Project scope:

```bash
npx jue apply --all --frozen
```

User scope:

```bash
npx jue apply --adapter claude --scope user --frozen
```

Wait for target-native confirmation. `unconfirmed` means no native confirmation path exists; report `failed` as a failure.

## 5. Verify and deliver

```bash
npx jue apply --all --check --frozen
npx jue inspect --diagnostics
```

User scope:

```bash
npx jue apply --adapter claude --scope user --check --frozen
```

Finally, ask the target Agent to read one generated Skill or rule and confirm it can discover it.

Delivery summary:

1. **Direction**: push or restore, with the repository and targets involved.
2. **Privacy**: what was synchronized, excluded, and checked.
3. **Restore**: install, frozen check, preview, apply, and native-confirmation status.
4. **Verification**: check, diagnostics, and Agent discovery results.
5. **Risks**: lock mismatches, unauthorized changes, unsupported capabilities, or unexecuted checks.
