const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vscode = require("vscode");

exports.run = async () => {
  const root = os.tmpdir();
  assert.equal(os.homedir(), path.join(root, "home"));
  assert.equal(process.env.JUE_HOME, path.join(os.homedir(), ".ai-jue"));
  const extension = vscode.extensions.getExtension("ai-jue.ai-jue-vscode");
  assert.equal(extension?.extensionPath, path.resolve(__dirname, ".."));
  await extension.activate();
  assert.ok(extension.isActive);
  if (process.env.JUE_TEST_SUITE) await require(process.env.JUE_TEST_SUITE).run();
  // A closed window can exit with status zero even if the suite never ran.
  fs.writeFileSync(path.join(root, "passed"), "ok");
};
