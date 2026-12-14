import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { git, transfer } from "../src/personal-sync/git";

it("terminates a stalled Git transport and permits a subsequent fetch", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "jue transport "));
  try {
    git(cwd, "init", "-b", "main");
    git(
      cwd,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgSign=false",
      "commit",
      "--allow-empty",
      "-m",
      "fixture",
    );
    git(cwd, "remote", "add", "origin", cwd);
    const child = path.join(cwd, "helper.cjs");
    fs.writeFileSync(
      child,
      'require("fs").writeFileSync("started", String(process.pid)); setInterval(() => {}, 1000);',
    );
    const quote = (s: string) =>
      "'" + s.replace(/\\/g, "/").replace(/'/g, "'\\''") + "'";
    git(
      cwd,
      "config",
      "remote.origin.uploadpack",
      quote(process.execPath) + " " + quote(child),
    );
    await expect(transfer(cwd, "fetch", ["origin"], 2000)).rejects.toThrow(
      "Git fetch timed out",
    );
    const pid = Number(fs.readFileSync(path.join(cwd, "started"), "utf8"));
    await expect
      .poll(
        () => {
          try {
            process.kill(pid, 0);
            return false;
          } catch (error) {
            return (error as NodeJS.ErrnoException).code === "ESRCH";
          }
        },
        { timeout: 3000 },
      )
      .toBe(true);
    git(cwd, "config", "--unset", "remote.origin.uploadpack");
    await transfer(cwd, "fetch", ["origin", "main"]);
    expect(git(cwd, "rev-parse", "FETCH_HEAD")).toBe(
      git(cwd, "rev-parse", "HEAD"),
    );
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);
