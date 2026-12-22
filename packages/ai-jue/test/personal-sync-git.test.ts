import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { git, stagePublication, transfer } from "../src/personal-sync/git";

it("terminates a stalled Git transport and permits a subsequent fetch", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "jue transport "));
  try {
    git(cwd, "init");
    git(cwd, "symbolic-ref", "HEAD", "refs/heads/main");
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

it("gives the initial clone extra time without extending background fetch or publish", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue clone "));
  const timeout = vi.spyOn(globalThis, "setTimeout");
  try {
    git(root, "init", "--bare", "remote");
    await transfer(root, "clone", ["remote", "checkout"]);
    expect(timeout).toHaveBeenCalledWith(expect.any(Function), 300_000);
    for (const operation of ["fetch", "push"] as const) {
      timeout.mockClear();
      await expect(transfer(root, operation, ["--invalid-option"])).rejects.toThrow("failed");
      expect(timeout).toHaveBeenCalledWith(expect.any(Function), 60_000);
    }
  } finally {
    timeout.mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it("keeps the full Git object ID separate from the history label", () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue history ")));
  try {
    git(root, "init", "--object-format=sha256", "-b", "main");
    const label = "Review skill and attachments";
    git(root, "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
      "-c", "commit.gpgSign=false", "commit", "--allow-empty", "-m", label);
    const revision = git(root, "rev-parse", "HEAD");
    expect(revision).toHaveLength(64);
    git(root, "clone", "--bare", ".", "remote.git");
    const home = path.join(root, "home");
    fs.mkdirSync(home);
    const cli = path.resolve(__dirname, "../dist/cli.js");
    const run = (...args: string[]) => execFileSync(process.execPath, [cli, ...args], {
      cwd: home, encoding: "utf8",
      env: { ...process.env, HOME: home, USERPROFILE: home, JUE_HOME: path.join(home, ".ai-jue") },
    });
    run("init", "--sync-repo", path.join(root, "remote.git"), "--adapter", "codex");
    expect(JSON.parse(run("inspect", "--sync", "--history"))).toEqual([{ revision, label }]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}, 15000);

it("checks exclusions only for untracked files inside the selected skill", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue stage "));
  try {
    git(root, "init");
    fs.mkdirSync(path.join(root, "review"));
    fs.writeFileSync(path.join(root, "review/check.md"), "original");
    git(root, "add", "--", "review/check.md");
    fs.writeFileSync(path.join(root, ".git/info/exclude"), "*.md\n");
    fs.writeFileSync(path.join(root, "other.md"), "outside selection");
    fs.writeFileSync(path.join(root, "review/check.md"), "updated");
    stagePublication(root, "review");
    expect(git(root, "show", ":review/check.md")).toBe("updated");
    fs.writeFileSync(path.join(root, "review/new.md"), "local");
    expect(() => stagePublication(root, "review")).toThrow(/Git excluded/);
    expect(git(root, "ls-files")).toBe("review/check.md");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
