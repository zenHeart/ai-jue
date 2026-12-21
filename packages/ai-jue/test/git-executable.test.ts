import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitExecutable } from "../src/git-executable";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("gitExecutable", () => {
  it("keeps the portable git command on Unix", () => {
    expect(gitExecutable({}, "darwin")).toBe("git");
  });

  it("resolves git.exe from the Windows PATH for Node spawn", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-git-"));
    roots.push(root);
    const executable = path.join(root, "git.exe");
    fs.writeFileSync(executable, "");
    expect(gitExecutable({ Path: root }, "win32")).toBe(executable);
    const quoted = [path.join(root, "absent"), '"' + root + '"'].join(path.delimiter);
    expect(gitExecutable({ PATH: quoted }, "win32")).toBe(executable);
  });

  it("skips a directory named git.exe before a valid Windows PATH entry", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-git-"));
    roots.push(root);
    const bin = path.join(root, "Git bin");
    fs.mkdirSync(path.join(root, "git.exe"));
    fs.mkdirSync(bin);
    const executable = path.join(bin, "git.exe");
    fs.writeFileSync(executable, "");
    const Path = [root, '"' + bin + '"'].join(path.delimiter);
    expect(gitExecutable({ Path }, "win32")).toBe(executable);
  });
});
