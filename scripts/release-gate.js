const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

function run(cmd, args) {
  const result = spawnSync(cmd, args, {
    cwd: path.resolve(__dirname, ".."),
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function assertFile(filePath, message) {
  if (!fs.existsSync(filePath)) {
    throw new Error(message || `Missing file: ${filePath}`);
  }
}

function main() {
  run("npm", ["test"]);
  run("npm", ["run", "docs:build"]);
  run("node", ["scripts/check-consistency.js"]);
  run("node", ["scripts/smoke-apply.js"]);
  run("node", ["scripts/smoke-published-guides.js", "--candidate"]);
  run("node", ["scripts/smoke-personal-sync.js", "--scale"]);
  run("node", ["--test", "scripts/consumer-package-list.test.js", "scripts/package-privacy-scan.test.js"]);
  run("npm", ["run", "privacy-scan:release"]);
  run("node", ["scripts/package-privacy-scan.js", "--candidate"]);
  run("npm", ["audit", "--audit-level=high", "--omit=dev"]);

  assertFile(path.resolve(__dirname, "../release-note.md"), "Missing release-note.md");
  assertFile(
    path.resolve(__dirname, "../packages/ai-jue/CHANGELOG.md"),
    "Missing packages/ai-jue/CHANGELOG.md",
  );

  console.log("Release gate checks passed.");
}

main();
