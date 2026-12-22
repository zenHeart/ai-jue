# Reuse a personal skill on another device

Personal sync transfers selected skills and attachments. To share rules, commands, project instructions, subagents, hooks or MCP declarations, [compose a team preset](./creating-a-preset.md), commit the project configuration and dependency lock, then [preview and apply](./local-preset-development.md) on each device. Keep permissions and credentials local.

After [setup](./start-with-a-prompt.md), use `/jue` in Claude Code or `$jue` in Codex.

1. **Device A** — “Make review available in all my projects. Show me what the private repository would receive.” Review the attachments and approve publication.
2. **Device B** — “Receive review from the same private repository. Compare any local copy first.” Check the revision, approve the download, then open a fresh session and ask review to read its checklist marker.
3. **Ongoing updates** — “Check for published revisions in the background.” Approve the schedule separately. Publish a new marker on A. Wait for B to receive it automatically and verify in a fresh session.
4. **Share with a team** — [Capture a project copy](./user-scope-and-reuse.md#capture) on B. The personal original stays in place.

<details><summary>Manual setup and sync commands</summary>

On Windows, if Git works in a terminal but Jue cannot find it, run `where.exe git` and `git --version` in that terminal. Check that a directory on `PATH` contains a regular file named `git.exe`. If only the Agent’s restricted shell fails to start, record that tool’s error code separately.

With the [user installer](./start-with-a-prompt.md), ask `jue` to “check this device before receiving my skills.” Preview with `jue init --sync-tools git --dry-run` for receiving or `jue init --sync-tools github --dry-run` for GitHub creation and publishing. Remove `--dry-run` to install missing packages with your package manager. Sign in via `gh auth login --web` when needed. Skip the global npm installation below if the installer is already in use.

On device A, [promote project skills to user scope](./user-scope-and-reuse.md) and choose what to publish. Bind device B to the same private Git repository and read the same attachment in a new session. To share with B’s team, [capture the skill in the project](./user-scope-and-reuse.md#capture).

## Personal skill sync

Use Node.js 22.12+ and Git. Install the CLI with `npm install -g ai-jue`. For collection and creation install the Adapters alongside it, for example `npm install -g ai-jue ai-jue-adapter-claude`. To start a new repository, run `gh auth login` and `gh auth setup-git`. Use the creation command below in place of `init --sync-repo`. Jue prepares the first commit on `main` locally before it asks GitHub to create the private repository. Set a Git author name and email for this commit.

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

An update reporting **Local edits** keeps your changes. For a **Conflict**, click **Manage sync**, then **Compare and resolve** to inspect both versions before choosing one. Other skills can update independently.

Confirm **Use incoming** to replace the entire selected skill, including its attachments. Check the updated file count and any remaining conflicts. Open **Compare and resolve** again to start with the next conflict.

Choose **Publish local** to review the change summary for the entire skill, including attachments and deletions. Confirm **Publish** to send it.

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

If you see `Git excluded`, Jue stopped before creating the remote repository or publishing a commit. Check the repository and skill `.gitignore` files and your global Git ignore rules. Keep private files excluded. Place only approved attachments in allowed paths, update their references in the skill and preview again.

Copy the full `revision` from history. Choose a commit containing the skill’s `SKILL.md` and add `--dry-run` to review the files and attachments. Once you confirm the changes, omit `--dry-run` to publish that version of the skill as a new commit.

Personal sync covers Claude Code, Codex, Grok Build skills with attachments. Codex and Grok Build share one copy. Select either for that directory. Sync comparisons and conflict keys for the shared directory use `codex/NAME`. Repeat `--adapter` and `--skill` when binding to select the device scope. Changes to configuration, scripts or dependencies require review of the new commit. Every 15 minutes while you are signed in, Jue checks for updates in the user profile you selected when enabling automatic receive. Offline devices retain their installed version. Diagnostics report the applied Git commit in `version` and local edits in `pending`. Verify native loading in a fresh Agent session.

The first preview stops at the trust prompt. Replace `COMMIT` with the full hash after checking the repository, including its configuration and dependencies. The trusted preview executes the repository configuration and lists planned writes. Publish only reviewed skill folders and attachments. After publishing, run `jue apply --sync` on each device, including the sender.

- **Project to user** — In a configured project, preview `jue apply --skill review --adapter claude --scope user --dry-run`. Review all writes and deletions before removing `--dry-run`. Publish the selected user skill to share it with another device.
- **User to project** — In the destination project, run `jue init --from claude --scope user --skill review --dry-run`, review conflicts and repeat without `--dry-run`. Preview `jue apply --skill review --adapter claude --scope project --dry-run` and apply. The user copy stays installed.
- **Duplicates and conflicts** — Identical files stay unchanged. Compare edits to the same skill and merge manually before publishing. Accepting the incoming version replaces the entire selected skill.
- **Offline history** — Run `jue inspect --sync --history` to review the bound branch as of the last successful fetch. The latest entry may still have unresolved local conflicts. Reconnect before restoring a revision.
- **Background receive** — Plain skill Markdown and Markdown references can arrive unattended. Review other changes by commit. Jue allows five minutes for the initial clone and 60 seconds for each fetch or push before starting cleanup. Cleanup time depends on system load. A failed fetch preserves installed files. Check `status` and `lastApplied` with `jue inspect --sync --diagnostics`, verify non-interactive Git access, then retry or wait for the next interval. After moving the CLI, turn automatic updates off and on to refresh its path.

Each activation binds a fresh job to the account and runtime directory. Scheduled and manual updates share the device lock. A job starting during registration waits briefly. Disabling or re-enabling invalidates the previous job.

The scheduler checks the operating system account and uses the home and runtime selected at activation, even if the login shell has a different environment.

</details>

## Keep local work safe

Unchanged revisions skip skill bodies. Use diagnostics to find local edits. A conflict stays pending while independent updates proceed. When a remote skill disappears, keep the local copy and release its binding. For a team checkout see [frozen inputs](../reference/cli/capability.md).
