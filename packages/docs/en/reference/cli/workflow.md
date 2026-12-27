# Core workflow

Start by [finding capabilities to reuse](../../guide/start-with-a-prompt.md). Use these controls for manual work and automation.

## jue init

- `jue init --from claude --skill review --dry-run` previews capture. Use `--scope user` to read personal skills and `--destination user` to save a personal source. Check `files` and `conflicts` before removing the preview flag.
- `jue init --adapter codex --yes` initializes a project with the default preset base. Preview the whole inventory when using `--from` for full native capture.
- When creating a configuration, `jue init --from <package#adapterId> --yes` uses that Adapter as the default target. For a package with one Adapter, pass its package name. Add `--adapter codex` to target Codex instead. Check `extensions` and `targets` in `jue.config.js`, then run `jue apply --dry-run`.
- In an existing project that explicitly declares its source Adapter and conversion Extension, `jue init --from <adapter> --dry-run` previews captured Extension values. Remove the preview flag to save them to `.agents/extensions.json`; `jue apply` revalidates them against the declared Capability registry. Conflicting files are never overwritten. This capture path currently uses the project scope and the default Artifact.
- `jue init --sync-tools git --dry-run` checks Git. Choose `github` to also check GitHub CLI. Get approval before installation.

## jue apply

- With a third-party Extension, `jue apply --check` also reads back selected Extension capabilities when the file plan is clean. Missing, different or unreadable values fail the check. Failed readback after writing triggers rollback of the batch. Verify native loading separately in the target Agent.
For a project, start with [`jue.config.js`](../project-config.md), original assets in `.agents/` or instructions in `AGENTS.md`. If the source is empty, preview, check and apply exit with `1`. Check the source directory with `jue inspect --assets`. To copy directly from another Agent, select it with `--from`.

- `jue apply --base-skills --adapter codex --scope user` installs the personal entry.
- `jue apply --skill review --adapter claude --dry-run` previews only that skill. Remove `--dry-run` after approval and then add `--check` to verify files.
- `--config` selects a source and `--scope project|user` a destination. `--from` reads native assets directly. `--all` selects all enabled targets, `--skip-unsupported` omits unsupported types, and `--artifact` selects the output format.
- Direct conversion reuses project instructions that both sides read in place. A [shared instruction conflict](../../guide/local-preset-development.md#shared-instructions) that would change the source stops the entire batch before writing.
- `--watch` watches project sources. See [frozen restore](./capability.md) for teams and [`jue apply --sync`](../../guide/cross-device-sync.md) for personal updates.

A multi-target preview, check or apply compares outputs for shared paths. Incompatible target settings exit with `1` and preserve the original files. When targets share project instructions, a target that is already up to date still matters. See [shared instructions](../../guide/local-preset-development.md#shared-instructions).

### Which source can update a copy? {#copy-ownership}

With CLI 3.2.3, a full apply, preview or check reports retained skills in flat project and user skill directories when the local record verifies the same source. This includes a configured empty skill set. Review the scope, Adapter, relative path and file status. Selected installs (`--skill`, `--base-skills`), personal sync, plugins and categorized layouts use separate checks. [Review a rename](../../guide/local-preset-development.md#retained-skills).

For `jue apply --from claude --adapter codex`, the same installed provider can also be selected by `claude-code` or its package name. Jue binds tracked copies to the workspace, configuration root, resolved package and location, Adapter ID and declared project layout. Updating the version in place keeps that identity. Verify internal input paths separately when a custom Adapter changes its own reading logic.

For an unchanged target with a source update, `--check` returns `3` before applying and `0` afterwards. A different provider, a local edit or an older direct conversion record with only the typed selector stops the update with `1`. A source conflict takes priority over pending updates in a batch. Preserve the files, local state and lockfile together. Rebuild in a separate empty project, compare all files and continue in the verified copy. Keep the original for rollback.

### Move or restore one retained skill

Specify one `--adapter`, an explicit `--scope` and either `--retire-skill ID` or `--restore-skill ID`. Use a full source and an installed Adapter. Apply all pending updates first. Retirement requires a full, nonempty skill set. When the last skill disappears, keep its copy for manual review. Preview with `--dry-run`. Repeat with `--confirm-plan` and its digest to move exactly that directory. Add `--check` to the confirmed command to inspect without writing. Pending returns `3`, already complete returns `0`, and a conflict returns `1`.

Keep the signed record and `backups/retired/` under the user runtime (normally `~/.ai-jue`) together. The record for a project stays in its own runtime. A same-filesystem move preserves nested files and modes. Restore into a vacant original location. If files, ownership or the plan have changed, preserve both locations and inspect the differences before retrying. Shared roots, unknown consumers, plugins, categorized skills and personal sync require separate review. [Walk through a rename](../../guide/local-preset-development.md#retained-skills).

### Shared output

When two selected Adapters require different contents for a whole file or the same Markdown block, preview, check and apply stop with `1` even if one target was already current. Core mappings report unchanged paths during writing. A custom writer can call `context.keepFile?.("shared.md")` for a file it still needs. Review custom writers that omit these declarations separately.

With 3.2.5, standard JSON mappings can share a file across targets. Distinct top-level keys can change together. Named entries such as individual MCP servers are compared as complete definitions. Dots are part of each ID. Reusing an identical local value leaves its ownership intact. To resolve a conflict, compare the named entry with the source in a separate workspace, or choose a new name. Keep unrelated settings and the original runtime records.

For project and workspace outputs, Jue records the source and participating Adapters when it creates flat Markdown files and mapped JSON fields. A later edit needs the same source, unchanged output and all recorded consumers. Omitted rules, commands, agents and named services stay in place. Review retained items on a full preview. For existing files with no verified record, use a fresh target for comparison. Keep standalone plugin builds, custom writers and other formats under separate review.

### Remove one consumer registration {#detach}

Follow the [shared copy example](../../guide/local-preset-development.md#detach). Specify one remaining Adapter, explicit scope and complete, current source. Pair `--detach-consumer` with `--shared-asset` for one active, signed skill directory or mapped Markdown or JSON contribution. The final consumer stays registered. Local edits, pending changes, stale confirmation or uncertain writers stop the operation with `1`. Compare the source and local copy before retrying. Previously shared items retain protection against retirement. Reapply together to register again and generate a new preview for any later change.

### Retire or restore one mapped output {#output-moves}

Use the [command sequence](../../guide/local-preset-development.md#retained-outputs) with one explicit Adapter, scope and a complete source with other mapped outputs. A signed record binds the source, installed writer, scope, path and optional JSON keys. For older records, apply the original full configuration with the item present before renaming it. Keep the existing copy if that evidence is unavailable.

Eligible units are one flat Markdown file (command, rule or sub-agent), one mapped JSON field (for example the entire hooks field), or one named service. Review the full unit. Multiple recorded consumers, authoring files, plugins, managed blocks and untracked writers require separate review. Omission alone keeps the copy. An edited target, occupied restore location, changed plan or invalid backup stops the operation with exit code `1`.

Retirement saves just the selected content under `backups/retired/` in the user runtime. Protect this directory like the original files. Keep the signed records, backup and lockfile together after recovery. JSON formatting may change. Confirm the original provider and restart the Agent to check discovery and trust.

## jue inspect

- `jue inspect --assets` inventories local assets. Add `--sessions` after obtaining consent for local history summaries.
- `jue inspect --sync --diagnostics` checks managed files for local edits. Use `--history` for sync history.
- `jue inspect --extension ai-jue-adapter-codex --diagnostics` checks a trusted extension. See [fixture checks](./extension.md).
