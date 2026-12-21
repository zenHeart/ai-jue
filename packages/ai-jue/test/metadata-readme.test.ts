import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

it("creates missing package READMEs once and keeps author edits byte-for-byte", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-metadata-"));
  try {
    const script = path.join(root, "scripts/update-metadata.js");
    fs.mkdirSync(path.dirname(script));
    fs.copyFileSync("scripts/update-metadata.js", script);
    for (const name of ["ai-jue", "ai-jue-core", "ai-jue-adapter-claude", "jue-preset-base", "jue-preset-internal"]) {
      const dir = path.join(root, "packages", name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name }));
    }
    const readme = path.join(root, "packages/ai-jue/README.md");
    const run = () => execFileSync(process.execPath, [script], { cwd: root });
    run();
    expect(fs.readFileSync(readme, "utf8")).toContain("# ai-jue");
    const original = "# AI 诀\r\n\r\nKeep this example.\r\n";
    fs.writeFileSync(readme, original);
    run();
    expect(fs.readFileSync(readme, "utf8")).toBe(original);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
