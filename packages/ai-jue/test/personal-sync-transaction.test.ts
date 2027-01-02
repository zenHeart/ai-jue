import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ensureUserRuntime, readDeviceState } from "../src/ownership";
import { planFiles, safe } from "../src/personal-sync/skills";
import { recover, transact, undo, normalizePersonalSyncChanges } from "../src/personal-sync/transaction";

let home: string;
let dir: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-recovery-"));
  dir = path.join(home, "state");
  fs.mkdirSync(dir);
  vi.spyOn(os, "homedir").mockReturnValue(home);
  vi.stubEnv("JUE_HOME", path.join(home, "runtime"));
  ensureUserRuntime(home, true);
});
afterEach(() => {
  vi.unstubAllEnvs();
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
      { job: undefined, version: "old" },
      { job: undefined, version: "new" },
      changes,
      () => {
        throw Error("interrupt");
      },
    ),
  ).toThrow("interrupt");
  expect(fs.readFileSync(file, "utf8")).toBe("first");
  const save = vi.fn();
  recover(dir, save);
  expect(save).toHaveBeenCalledWith({ job: undefined, version: "new" });
  expect(fs.existsSync(path.join(dir, "pending.json"))).toBe(false);
  fs.writeFileSync(file, "local edit");
  expect(() => undo(dir, { job: undefined, version: "new" }, save)).toThrow(
    "Local edit requires review",
  );
  expect(fs.readFileSync(file, "utf8")).toBe("local edit");
});

it("keeps the current scheduler setting when undoing a scheduled receive", () => {
  const before = { job: "original", version: "old" };
  const after = { job: "original", version: "new" };
  const save = vi.fn();
  const changes = planFiles(
    "skills/demo",
    new Map(),
    new Map([["SKILL.md", Buffer.from("new")]]),
  );
  transact(dir, before, after, changes, save);
  undo(dir, { ...after, job: undefined }, save);
  expect(save).toHaveBeenLastCalledWith({ job: undefined, version: "old" });
});

it("rejects modified or repurposed recovery records before applying files", () => {
  const changes = planFiles("skills/demo", new Map(), new Map([["SKILL.md", Buffer.from("new")]]));
  const save = vi.fn();
  transact(dir, {}, {}, changes, save);
  save.mockClear();
  const pending = path.join(dir, "pending.json");
  fs.copyFileSync(path.join(dir, "backup.json"), pending);
  expect(() => recover(dir, save)).toThrow("Untrusted device state");
  const state = JSON.parse(fs.readFileSync(pending, "utf8"));
  state.data = state.data.replace("skills/demo", "skills/other");
  fs.writeFileSync(pending, JSON.stringify(state));
  expect(() => recover(dir, save)).toThrow("Untrusted device state");
  expect(fs.existsSync(path.join(home, "skills/other"))).toBe(false);
  expect(save).not.toHaveBeenCalled();
});

it("records one physical change for identical plans and undoes it once", () => {
  const changes = planFiles("skills/shared", new Map(), new Map([["SKILL.md", Buffer.from("same")]]));
  const before = { job: undefined, version: "old" };
  const after = { job: undefined, version: "new" };
  const save = vi.fn();
  transact(dir, before, after, [...changes, ...changes], save);
  const receipt = readDeviceState<{ forward: unknown[]; reverse: unknown[] }>(safe(dir, "backup.json"));
  expect(receipt.forward).toHaveLength(1);
  expect(receipt.reverse).toHaveLength(1);
  expect(fs.readFileSync(path.join(home, "skills/shared/SKILL.md"), "utf8")).toBe("same");
  undo(dir, after, save);
  expect(fs.existsSync(path.join(home, "skills/shared/SKILL.md"))).toBe(false);
});

it("rejects non-equivalent plans for one physical file before journaling or writing neighbors", () => {
  const make = (value: string) => planFiles("skills/shared", new Map(), new Map([["SKILL.md", Buffer.from(value)]]));
  const neighbor = planFiles("skills/neighbor", new Map(), new Map([["SKILL.md", Buffer.from("neighbor")]]));
  const save = vi.fn();
  let failure: unknown;
  try { transact(dir, {}, {}, [...neighbor, ...make("first"), ...make("second")], save); } catch (error) { failure = error; }
  expect(fs.existsSync(path.join(home, "skills/shared/SKILL.md"))).toBe(false);
  expect(fs.existsSync(path.join(home, "skills/neighbor/SKILL.md"))).toBe(false);
  expect(fs.existsSync(path.join(dir, "pending.json"))).toBe(false);
  expect(fs.existsSync(path.join(dir, "backup.json"))).toBe(false);
  expect(save).not.toHaveBeenCalled();
  expect(String(failure)).toMatch(/Conflicting personal sync plans/);
});

it("does not merge equal bytes with different approval metadata", () => {
  const [change] = planFiles("skills/shared", new Map(), new Map([["SKILL.md", Buffer.from("same")]]));
  expect(() => normalizePersonalSyncChanges(home, [change, { ...change, requiresApproval: true }]))
    .toThrow(/Conflicting personal sync plans/);
  expect(fs.existsSync(path.join(home, "skills/shared/SKILL.md"))).toBe(false);
});
