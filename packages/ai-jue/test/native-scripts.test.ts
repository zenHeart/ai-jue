import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { createTempProject } from "./helpers/temp-project";

const scripts = path.resolve(__dirname, "../../../scripts");
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

it.skipIf(process.platform === "win32")("keeps smoke apply inside its fixtures under a Git checkout", () => {
  const root = createTempProject("jue-smoke-parent-");
  roots.push(root);
  // Fail immediately if the smoke command resolves the enclosing project's config.
  fs.writeFileSync(path.join(root, "jue.config.js"), 'throw Error("outer config loaded")');
  const before = fs.readdirSync(root);
  const run = spawnSync(process.execPath, [path.join(scripts, "smoke-apply.js")], {
    cwd: root,
    env: { PATH: process.env.PATH, TMPDIR: root, HOME: os.tmpdir() },
    encoding: "utf8",
  });
  expect(run.status, run.stderr).toBe(0);
  expect(fs.readdirSync(root)).toEqual(before);
}, 30_000);

it.skipIf(process.platform === "win32")("replays the Claude rollback offline and preserves existing output", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-rollback-script-"));
  roots.push(root);
  // Stub only the validator. The Adapter and Core write and roll back real files.
  fs.writeFileSync(path.join(root, "claude"), `#!/bin/sh
[ "$1 $2 $4" = "plugin validate --strict" ] || exit 1
[ -f "$3/commands/status.md" ] && [ ! -e "$3/commands/extra.md" ] && [ ! -e "$3/hooks" ] || exit 1
echo validated >> "$HOME/checks"
echo "Validation passed"
`, { mode: 0o700 });
  const run = () => spawnSync(process.execPath, [path.join(scripts, "verify-claude-native.js"), "fixture"], {
    cwd: root,
    env: { PATH: root, HOME: root, TMPDIR: root },
    encoding: "utf8",
  });
  const first = run();
  expect(first.status, first.stderr).toBe(0);
  expect(first.stdout).toContain("SKIPPED");
  const original = path.join(root, "fixture/hooks");
  fs.writeFileSync(original, "local");
  expect(run().status).toBe(1);
  expect(fs.readFileSync(original, "utf8")).toBe("local");
  expect(fs.readFileSync(path.join(root, "checks"), "utf8")).toBe("validated\nvalidated\n");
});
