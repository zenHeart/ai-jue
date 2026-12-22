const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const vscode = require("vscode");

exports.run = async () => {
  const root = os.tmpdir();
  assert.equal(os.homedir(), path.join(root, "home"));
  assert.equal(process.env.JUE_HOME, path.join(os.homedir(), ".ai-jue"));
  const extension = vscode.extensions.getExtension("ai-jue.ai-jue-vscode");
  assert.equal(extension?.extensionPath, path.resolve(__dirname, ".."));
  // Calling activate() here would hide a missing startup event.
  for (let i = 0; i < 100 && !extension.isActive; i++) await delay(100);
  assert.ok(extension.isActive, "ai-jue did not activate on startup");
  const commands = await vscode.commands.getCommands(true);
  for (const { command } of extension.packageJSON.contributes.commands) {
    assert.ok(commands.includes(command), command);
  }
  await require(process.env.JUE_TEST_SUITE || "./native-snippets.cjs").run();
  // A closed window can exit with status zero even if the suite never ran.
  fs.writeFileSync(path.join(root, "passed"), "ok");
};
