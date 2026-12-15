# Reuse a personal skill on another device

With the [user installer](./start-with-a-prompt.md), ask `ai-jue` to “check this device before receiving my skills.” Preview with `jue init --sync-tools git --dry-run` for receiving or `jue init --sync-tools github --dry-run` for GitHub creation and publishing. Remove `--dry-run` to install missing packages with your package manager. Sign in via `gh auth login --web` when needed. Skip the global npm installation below if the installer is already in use.

On device A, [promote project skills to user scope](./user-scope-and-reuse.md) and choose what to publish. Bind device B to the same private Git repository and read the same attachment in a new session. To share with B’s team, [capture the skill in the project](./user-scope-and-reuse.md#capture).

## Personal skill sync

Use Node.js 22.12+ and Git. Install the CLI with `npm install -g ai-jue`. For collection and creation install the Adapters alongside it, for example `npm install -g ai-jue ai-jue-adapter-claude`. To start a new repository, run `gh auth login` and `gh auth setup-git`. Use the creation command below in place of `init --sync-repo`.

Run these commands with an installed ai-jue CLI. Substitute your private asset repository. Bind once, then update from any project. The first preview identifies the commit to review and trust. Background updates receive published changes. Local edits are published explicitly.

```sh
jue init --sync-repo https://github.com/OWNER/ASSETS.git --adapter claude
jue apply --sync --dry-run
jue apply --sync --trust-revision COMMIT --dry-run
jue apply --sync --trust-revision COMMIT
jue apply --sync
jue inspect --sync --diagnostics
```

With the ai-jue extension installed from this repository, in the VS Code command palette, choose **ai-jue: Manage Personal Skill Sync** to connect a repository and select Agents. Click **AI-Jue** in the status bar to receive updates. Private repository creation and publishing use an authenticated GitHub CLI. Receiving uses your Git credentials. An existing npm asset repository should track its package lock and declare its Adapters and Presets. For CLI creation, install the selected Adapters alongside the CLI first.

| Task | Command |
| --- | --- |
| List skills on the old device | `jue init --from claude --scope user --dry-run` |
| Collect one skill into the current asset repository | `jue init --from claude --scope user --skill review` |
| Create and publish a private repository from an old skill | `jue init --create-private OWNER/ASSETS --adapter claude --from claude --skill review` |
| Publish an edit | Preview with `jue apply --sync --publish claude/review --dry-run`, then omit `--dry-run` |
| Compare conflicting files | `jue apply --sync --compare claude/review` · If prompted on first receive or after executable changes, review the commit and append `--trust-revision COMMIT`. |
| Accept the repository version | `jue apply --sync --accept-remote claude/review --trust-revision COMMIT` |
| Keep local or merge manually | Edit the local file and publish with `--publish claude/review --trust-revision COMMIT` |
| Enable automatic receive | `jue apply --sync --automatic on`; use `off` to disable |
| Restore a historical skill | `jue inspect --sync --history`, then `jue apply --sync --restore claude/review --revision COMMIT` |
| Undo the last local write | Disable automatic receive, then run `jue apply --sync --undo` |
| Disconnect | `jue apply --sync --disconnect` keeps the installed skills |

Personal sync supports Claude Code and Codex user skills, including attachments. Repeat `--adapter` and `--skill` when binding to select the device scope. Changes to configuration, scripts or dependencies require review of the new commit. Every 15 minutes while you are signed in, Jue checks for updates in the user profile you selected when enabling automatic receive. Offline devices retain their installed version. Diagnostics report the applied Git commit in `version` and local edits in `pending`. Verify native loading in a fresh Agent session.

The first preview stops at the trust prompt. Replace `COMMIT` with the full hash after checking the repository, including its configuration and dependencies. The trusted preview executes the repository configuration and lists planned writes. Publish only reviewed skill folders and attachments. After publishing, run `jue apply --sync` on each device, including the sender.

- **Project to user** — In a configured project, preview `jue apply --skill review --adapter claude --scope user --dry-run`. Review all writes and deletions before removing `--dry-run`. Publish the selected user skill to share it with another device.
- **User to project** — In the destination project, run `jue init --from claude --scope user --skill review --dry-run`, review conflicts and repeat without `--dry-run`. Preview `jue apply --skill review --adapter claude --scope project --dry-run` and apply. The user copy stays installed.
- **Duplicates and conflicts** — Identical files stay unchanged. Compare edits to the same skill and merge manually before publishing. Accepting the incoming version replaces the entire selected skill.
- **Background receive** — Plain skill Markdown and Markdown references can arrive unattended. Review other changes by commit. Jue starts terminating a stalled Git transfer after 60 seconds. Cleanup time depends on system load. A failed fetch preserves installed files. Check `status` and `lastApplied` with `jue inspect --sync --diagnostics`, verify non-interactive Git access, then retry or wait for the next interval. After moving the CLI, turn automatic updates off and on to refresh its path.

## Restore configuration and presets together

For a complete project restore, rebuild from a trusted repository. Check that local preset paths resolve on the new machine.

### 1. Create a personal asset repository

Track at least:

- `ai.config.js`;
- `.ai/`;
- `package.json` and its lockfile;
- `ai-jue.lock` when present;
- local Preset source or an explicit version reference.

Exclude `node_modules/`, build outputs, caches, sessions, keys, internal paths,
and Agent user-level state. Inject MCP credentials at runtime; never write them
into the asset repository.

### 2. Check before pushing

From the asset repository:

```bash
git status --short
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --adapter claude --scope user --dry-run --frozen
```

If the repository has no privacy script, perform a read-only check for
credentials, absolute paths, and internal domains. State clearly that the
repository privacy gate did not run. Show changes, exclusions, and verification
results; commit or push only after confirmation.

### 3. Restore on a new device

Confirm the repository and target directory first. For an existing clone, update
it after user confirmation:

```bash
git pull --ff-only
```

If no clone exists, confirm the target path and clone the specified repository.
Install dependencies:

```bash
npm ci
```

Run the frozen check and preview first:

```bash
npx jue apply --all --dry-run --frozen
```

If `--frozen` fails, stop and report the lock or Capability mismatch. Never update
the lock automatically.

### 4. Apply to a project or user scope

Project scope:

```bash
npx jue apply --all --frozen
```

User scope:

```bash
npx jue apply --adapter claude --scope user --dry-run --frozen
npx jue apply --adapter claude --scope user --frozen
```

Wait for target-native confirmation. `unconfirmed` means no native confirmation
path exists; report `failed` as a failure.

### 5. Verify

```bash
npx jue apply --all --check --frozen
```

User scope:

```bash
npx jue apply --adapter claude --scope user --check --frozen
```

Finally, ask the target Agent to read one generated Skill or rule and confirm it
can discover it.
