import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { planPersonalSyncReceive } from "../src/personal-sync/receive-plan";
import { filesAt, hashes } from "../src/personal-sync/skills";
import { ensureUserRuntime } from "../src/ownership";
import { transact } from "../src/personal-sync/transaction";

let home: string, stage: string, root: string;
const targets = ["a", "@fixture/extension#b", "neighbor"];
const dirs = { a: "shared", "@fixture/extension#b": "shared", neighbor: "separate" };
const a = "a/demo", b = "@fixture/extension#b/demo", n = "neighbor/demo";
function put(root: string, relative: string, content: string) {
  const folder = path.join(root, relative);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "SKILL.md"), content);
}
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-shared-receive-"));
  home = path.join(root, "home"); stage = path.join(root, "stage");
  put(home, "shared/demo", "# Local"); put(stage, "shared/demo", "# Remote");
  put(home, "separate/demo", "# Local neighbor"); put(stage, "separate/demo", "# Remote neighbor");
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
const baseline = (dir: string) => hashes(filesAt(home, dir));
it("does not borrow another identity's authority, keeps its baselines and allows a separate neighbor", () => {
  const base = { [a]: baseline("shared/demo"), [n]: baseline("separate/demo") };
  const result = planPersonalSyncReceive(home, stage, targets, [], dirs, base, "");
  expect(result.physicalChanges.map(c => c.path)).toEqual(["separate/demo/SKILL.md"]);
  expect(result.conflicts).toEqual(expect.arrayContaining([a,b]));
  expect(result.next[a]).toEqual(base[a]);
  expect(result.next).not.toHaveProperty(b);
  expect(fs.readFileSync(path.join(home,"shared/demo/SKILL.md"),"utf8")).toBe("# Local");
});
it("single exact confirmation does not authorize a second conflicting identity", () => {
  const result = planPersonalSyncReceive(home, stage, targets.slice(0,2), [], dirs, {}, a);
  expect(result.matched).toBe(true);
  expect(result.physicalChanges).toEqual([]);
  expect(result.conflicts).toEqual(expect.arrayContaining([a,b]));
  expect(result.next).toEqual({});
});
it("two independently matching baselines yield exactly one physical write", () => {
  const base = { [a]: baseline("shared/demo"), [b]: baseline("shared/demo") };
  const result = planPersonalSyncReceive(home, stage, targets.slice(0,2), [], dirs, base, "");
  expect(result.physicalChanges.map(c => c.path)).toEqual(["shared/demo/SKILL.md"]);
  expect(result.conflicts).toEqual([]);
  expect(result.next[a]).toEqual(result.next[b]);
});
it("an already equivalent unowned asset is not silently enrolled", () => {
  put(stage,"shared/demo","# Local");
  const result = planPersonalSyncReceive(home, stage, targets.slice(0,2), [], dirs, {}, "");
  expect(result.physicalChanges).toEqual([]);
  expect(result.next).toEqual({});
});
it("a pending local edit blocks an authorized peer even in incremental receive", () => {
  const base = {
    [a]: baseline("shared/demo"),
    [b]: hashes(filesAt(stage, "shared/demo")),
  };
  const result = planPersonalSyncReceive(home, stage, [targets[1], targets[0]], [], dirs, base, "", new Set(["demo"]));
  expect(result.physicalChanges).toEqual([]);
  expect(result.pending).toEqual([b]);
  expect(result.conflicts).toEqual([a]);
  expect(result.next).toEqual(base);
});
it("remote omission retains the existing local file without acquiring a new baseline", () => {
  fs.rmSync(path.join(stage, "shared/demo"), { recursive: true });
  const base = { [a]: baseline("shared/demo"), [b]: baseline("shared/demo") };
  const result = planPersonalSyncReceive(home, stage, targets.slice(0,2), [], dirs, base, "");
  expect(result.physicalChanges).toEqual([]);
  expect(result.next).toEqual({});
  expect(fs.readFileSync(path.join(home,"shared/demo/SKILL.md"),"utf8")).toBe("# Local");
});

it("the transaction changes only the authorized neighbor and persists no new shared baseline", () => {
  const base = { [a]: baseline("shared/demo"), [n]: baseline("separate/demo") };
  const result = planPersonalSyncReceive(home, stage, targets, [], dirs, base, "");
  const runtime = path.join(home, "runtime");
  const stateDir = path.join(runtime, "sync");
  const save = vi.fn();
  vi.spyOn(os, "homedir").mockReturnValue(home);
  vi.stubEnv("JUE_HOME", runtime);
  try {
    ensureUserRuntime(home, true);
    fs.mkdirSync(stateDir, { recursive: true });
    transact(stateDir, base, result.next, result.physicalChanges, save);
    expect(fs.readFileSync(path.join(home, "shared/demo/SKILL.md"), "utf8")).toBe("# Local");
    expect(fs.readFileSync(path.join(home, "separate/demo/SKILL.md"), "utf8")).toBe("# Remote neighbor");
    expect(save).toHaveBeenCalledWith({ [a]: base[a], [n]: hashes(filesAt(stage, "separate/demo")) });
    expect(fs.existsSync(path.join(stateDir, "pending.json"))).toBe(false);
  } finally {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  }
});
