const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const app = "/Applications/Visual Studio Code.app/Contents/MacOS/Code";
const extension = path.resolve(__dirname, "../packages/vscode-extension");

function verify(suite, launch = spawnSync) {
  // A short path keeps VS Code's Unix socket names within the macOS limit.
  const tmp = process.platform === "darwin" ? "/private/tmp" : os.tmpdir();
  const root = fs.mkdtempSync(path.join(tmp, "jue-vsc-"));
  const home = path.join(root, "home");
  try {
    fs.mkdirSync(home);
    const args = [
      // A disposable HOME has no login keychain. Scope both switches to tests.
      "--use-mock-keychain", "--use-inmemory-secretstorage",
      "--user-data-dir=" + path.join(root, "data"),
      "--extensions-dir=" + path.join(root, "extensions"),
      "--disable-extensions", "--disable-updates", "--disable-telemetry",
      "--skip-welcome", "--skip-release-notes", "--skip-add-to-recently-opened",
      "--new-window", "--extensionDevelopmentPath=" + extension,
      "--extensionTestsPath=" + path.join(extension, "test/native-host.cjs"),
    ];
    const result = launch(app, args, {
      cwd: root, stdio: "inherit", timeout: 60000,
      env: {
        PATH: process.env.PATH, HOME: home, TMPDIR: root + path.sep,
        JUE_HOME: path.join(home, ".ai-jue"), AI_JUE_DISABLE_AUTO_INSTALL: "1",
        npm_config_offline: "true", JUE_TEST_SUITE: suite && path.resolve(suite),
      },
    });
    if (result.error) throw result.error;
    if (result.status !== 0 || !fs.existsSync(path.join(root, "passed"))) {
      throw Error("VS Code native tests did not finish successfully");
    }
    return result.pid;
  } finally {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (require.main === module) {
  if (process.platform !== "darwin" || process.argv.length > 3) {
    throw Error("On macOS run node scripts/verify-vscode-native.js [suite.cjs]");
  }
  const pid = verify(process.argv[2]);
  console.log("VS Code native tests passed, PID", pid);
}

module.exports = { verify };
