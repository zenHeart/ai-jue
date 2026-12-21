import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Keep CLI root discovery inside the fixture even when TMPDIR belongs to a checkout. */
export function createTempProject(prefix: string, parent = os.tmpdir()): string {
  const root = fs.mkdtempSync(path.join(parent, prefix));
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT },
  });
  return root;
}
