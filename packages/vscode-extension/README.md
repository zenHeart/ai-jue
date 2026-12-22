# ai-jue for VS Code

See [project commands](../docs/en/guide/configuration-guide.md#run-project-commands-in-vs-code) for Initialize, Apply Configuration and Check Updates.

Open the repository root for Git projects. With several folders open, select the same project for Initialize, Check Updates and Apply Configuration. Cancelling the folder picker leaves every project untouched.

To try one project skill, insert the `jue-config` snippet in an empty `jue.config.js`. Choose the project module format and either Codex or Claude Code. Use **Check Updates** before applying, then verify the marker in a new session.

For a shared handbook, choose Claude Code and insert `ai-mcp` above `skills:`. Check `.mcp.json` and replace the placeholder URL before connecting. [Compare both targets](../docs/en/guide/local-preset-development.md) before applying the same preset to Codex.

Use **ai-jue: Manage Personal Skill Sync** from the command palette to connect your private asset repository and select Claude Code or Codex. Click **AI-Jue** in the status bar to update the selected user skills from any workspace.

The management menu supports collecting and publishing local skills, comparing conflicting files, restoring a Git revision, undoing a local receive, and turning background updates on or off. Repository creation and publication use the authenticated GitHub CLI. Git uses your device credentials.

For the CLI equivalents and supported asset layout, see the [personal sync guide](../docs/en/guide/cross-device-sync.md).

## Native tests on macOS

From the repository root, build the workspace and run the extension in a fresh VS Code window.

```sh
npm run build
npm run compile -w ai-jue-vscode
node scripts/verify-vscode-native.js
```

The default run checks startup activation, command discovery and both snippet choices in the editor. It uses the bundled CLI to check the saved configurations and read back the output. It runs without a trusted project folder or a live MCP connection.

For additional checks, pass a CommonJS file exporting an async `run()` function as the final argument. Use the same launcher for one-off tests. It creates a disposable home and editor profile, uses a mock keychain and keeps secrets in memory. Use synthetic data only. The launcher checks extension activation and waits for the suite to finish before reporting success.
