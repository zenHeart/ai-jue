import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { planFiles } from "../src/personal-sync/skills";
import { recover, transact, undo } from "../src/personal-sync/transaction";

let home: string;
let dir: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-recovery-"));
  dir = path.join(home, "state");
  fs.mkdirSync(dir);
  vi.spyOn(os, "homedir").mockReturnValue(home);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(home, { recursive: true, force: true });
});
it("resumes a receive whose baseline could not be saved and refuses to undo a subsequent user edit", () => {
  const folder = "skills/demo";
  const file = path.join(home, folder, "SKILL.md");
  const changes = planFiles(
    folder,
    new Map(),
    new Map([["SKILL.md", Buffer.from("first")]]),
  );
  expect(() =>
    transact(
      dir,
      { automatic: false, version: "old" },
      { automatic: false, version: "new" },
      changes,
      () => {
        throw Error("interrupt");
      },
    ),
  ).toThrow("interrupt");
  expect(fs.readFileSync(file, "utf8")).toBe("first");
  const save = vi.fn();
  recover(dir, save);
  expect(save).toHaveBeenCalledWith({ automatic: false, version: "new" });
  expect(fs.existsSync(path.join(dir, "pending.json"))).toBe(false);
  fs.writeFileSync(file, "local edit");
  expect(() => undo(dir, { automatic: false, version: "new" }, save)).toThrow(
    "Local edit requires review",
  );
  expect(fs.readFileSync(file, "utf8")).toBe("local edit");
});

it("keeps the current scheduler setting when undoing a scheduled receive", () => {
  const before = { automatic: true, version: "old" };
  const after = { automatic: true, version: "new" };
  const save = vi.fn();
  const changes = planFiles(
    "skills/demo",
    new Map(),
    new Map([["SKILL.md", Buffer.from("new")]]),
  );
  transact(dir, before, after, changes, save);
  undo(dir, { ...after, automatic: false }, save);
  expect(save).toHaveBeenLastCalledWith({ automatic: false, version: "old" });
});
