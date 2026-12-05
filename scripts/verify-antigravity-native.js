#!/usr/bin/env node

/**
 * Verify the Antigravity Adapter against the native plugin validator without
 * reading or changing the operator's real Antigravity home.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const fixture = path.join(repoRoot, "packages/ai-jue-adapter-antigravity/fixtures/plugin");

function isolatedEnv(home) {
  const env = { HOME: home, USERPROFILE: home };
  for (const key of ["PATH", "SystemRoot", "ComSpec", "PATHEXT", "TEMP", "TMP"]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-antigravity-native-home-"));
try {
  execFileSync("agy", ["plugin", "validate", "--strict", "--json", fixture], {
    cwd: repoRoot,
    env: isolatedEnv(home),
    stdio: "inherit",
    timeout: 30_000,
  });
  console.log("\nAntigravity plugin native validation passed with an isolated HOME.");
} catch (error) {
  const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
  if (status === null || status === undefined) {
    console.error("Antigravity native validation could not run. Ensure agy is on PATH.");
  }
  process.exitCode = 1;
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
