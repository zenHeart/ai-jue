import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import { afterEach, expect, it, vi } from "vitest";
import { confirm } from "../src/confirm";

vi.mock("child_process", () => ({ execFileSync: vi.fn() }));
const run = vi.mocked(execFileSync);
const plugin = { artifactRoot: "sample plugin", scope: "project", artifactKind: "plugin" } as const;

afterEach(() => {
  vi.unstubAllEnvs();
  run.mockReset();
});

it("validates once in a temporary home without passing the caller's environment", async () => {
  vi.stubEnv("JUE_PARENT_MARKER", "synthetic");
  expect((await confirm([], plugin)).status).toBe("confirmed");
  expect(run).toHaveBeenCalledTimes(1);
  const [bin, args, options] = run.mock.calls[0];
  expect(bin).toBe("agy");
  expect(args).toEqual(["plugin", "validate", "--strict", "--json", path.resolve(plugin.artifactRoot)]);
  const home = options?.env?.HOME;
  expect(home).toBeTruthy();
  expect(home).not.toBe(process.env.HOME);
  expect(options?.cwd).toBe(home);
  expect(options?.env?.USERPROFILE).toBe(home);
  expect(options?.env?.JUE_PARENT_MARKER).toBeUndefined();
  expect(fs.existsSync(home!)).toBe(false);
});

it.each([
  ["ENOENT", "unconfirmed"],
  ["EACCES", "failed"],
  ["ETIMEDOUT", "failed"],
  [undefined, "failed"],
])("handles validator error %s without forwarding native output", async (code, status) => {
  run.mockImplementation(() => {
    throw Object.assign(new Error("synthetic diagnostic detail"), { code });
  });
  const result = await confirm([], plugin);
  expect(result.status).toBe(status);
  expect(result.evidence).not.toContain("synthetic diagnostic detail");
  const home = run.mock.calls[0][2]?.env?.HOME;
  expect(home).toBeTruthy();
  expect(fs.existsSync(home!)).toBe(false);
});

it.each(["project", "user"] as const)("leaves %s skill discovery to the desktop client", async (scope) => {
  expect((await confirm([], { artifactRoot: ".", scope })).status).toBe("unconfirmed");
  expect(run).not.toHaveBeenCalled();
});
