# Keep independent asset IDs and original content

Breaking release. Upgrade the CLI, Core, Adapters and base preset together.
Remove the language key from project configuration and omit language arguments
from CLI and installer calls. Extension authors should remove language parameters
from loader calls and use the Core 4 peer range.

Flat files such as method.md and method.en.md now define separate assets.
Review existing files before applying and preview with `jue apply --dry-run`.
Keep originals and reconcile managed-file conflicts explicitly. Each official asset
ships in English. User content and attachments retain their source language.

- ai-jue-core@v4.0.0
- ai-jue-adapter-antigravity@v4.0.0
- ai-jue-adapter-claude@v4.0.0
- ai-jue-adapter-codex@v4.0.0
- ai-jue-adapter-hermes@v4.0.0
- ai-jue-adapter-openclaw@v4.0.0
- ai-jue-adapter-workbuddy@v4.0.0
- ai-jue@v4.0.0
- jue-preset-base@v4.0.0
