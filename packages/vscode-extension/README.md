# ai-jue for VS Code

See [project commands](../docs/en/guide/configuration-guide.md#run-project-commands-in-vs-code) for Initialize, Apply Configuration and Check Updates.

To try one project skill, insert the `jue-config` snippet in an empty `jue.config.js`. Choose the project module format and either Codex or Claude Code. Use **Check Updates** before applying, then verify the marker in a new session.

Use **ai-jue: Manage Personal Skill Sync** from the command palette to connect your private asset repository and select Claude Code or Codex. Click **AI-Jue** in the status bar to update the selected user skills from any workspace.

The management menu supports collecting and publishing local skills, comparing conflicting files, restoring a Git revision, undoing a local receive, and turning background updates on or off. Repository creation and publication use the authenticated GitHub CLI. Git uses your device credentials.

For the CLI equivalents and supported asset layout, see the [personal sync guide](../docs/en/guide/cross-device-sync.md).
