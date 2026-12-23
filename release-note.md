# Keep independent asset IDs and original content

Version 3.2 removes asset language selection. Official assets ship in English.
User content and attachments retain their original language. Flat files such
as `method.md` and `method.en.md` now define separate assets.

## Upgrade from 3.1

Use the 3.2 installer with the matching CLI, Core, Adapters and base preset.
A fresh resolution of a 3.1 dependency range can select the 3.2 CLI. Older
installer scripts that pass `--lang` will then fail. Keep the previous lockfile
if you need to reproduce the old installation.

Remove `language` from project configuration and omit language arguments from
CLI and installer calls. Extension authors should remove language parameters
from loader calls and check their peer range against Core 3.2.0.

Preview with `jue apply --dry-run` and check the target IDs. When upgrading
a managed 3.1 starter with `--base-skills`, Jue verifies the full directory
against the installation record. It backs up the four retired reference
files under `backups/starter/` in the active runtime before removing them
from the skill. Local modifications or additional files stop the upgrade.
Keep the original directory and records intact if a conflict occurs.

## Packages

- ai-jue-core@v3.2.0
- ai-jue-adapter-antigravity@v3.2.0
- ai-jue-adapter-claude@v3.2.0
- ai-jue-adapter-codex@v3.2.0
- ai-jue-adapter-hermes@v3.2.0
- ai-jue-adapter-openclaw@v3.2.0
- ai-jue-adapter-workbuddy@v3.2.0
- ai-jue@v3.2.0
- jue-preset-base@v3.2.0
