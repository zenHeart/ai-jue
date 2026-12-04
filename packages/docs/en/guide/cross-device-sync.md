# Cross-Device Sync and New-Machine Restore

Synchronize reusable sources and lock data across devices, not Agent runtime
state. Version the asset repository, validate it with `--frozen` on the new
machine, and regenerate target files.

## 1. Create a personal asset repository

Track at least:

- `ai.config.js`;
- `.ai/`;
- `package.json` and its lockfile;
- `ai-jue.lock` when present;
- local Preset source or an explicit version reference.

Exclude `node_modules/`, build outputs, caches, sessions, keys, internal paths,
and Agent user-level state. Inject MCP credentials at runtime; never write them
into the asset repository.

## 2. Check before pushing

From the asset repository:

```bash
git status --short
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --all --check --frozen
```

If the repository has no privacy script, perform a read-only check for
credentials, absolute paths, and internal domains. State clearly that the
repository privacy gate did not run. Show changes, exclusions, and verification
results; commit or push only after confirmation.

## 3. Restore on a new device

Confirm the repository and target directory first. For an existing clone, update
it after user confirmation:

```bash
git pull --ff-only
```

If no clone exists, confirm the target path and clone the specified repository.
Install dependencies:

```bash
npm install
```

Run the frozen check and preview first:

```bash
npx jue apply --all --check --frozen
npx jue apply --all --dry-run
```

If `--frozen` fails, stop and report the lock or Capability mismatch. Never update
the lock automatically.

## 4. Apply to a project or user scope

Project scope:

```bash
npx jue apply --all
```

User scope:

```bash
npx jue apply --adapter claude --scope user
```

Wait for target-native confirmation. `unconfirmed` means no native confirmation
path exists; report `failed` as a failure.

## 5. Verify

```bash
npx jue apply --all --check
npx jue inspect --diagnostics
```

User scope:

```bash
npx jue apply --adapter claude --scope user --check
```

Finally, ask the target Agent to read one generated Skill or rule and confirm it
can discover it.
