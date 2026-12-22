import fs from "node:fs";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import { createRepository } from "../src/personal-sync/create-repository";

const { execute, install } = vi.hoisted(() => ({
  execute: vi.fn(),
  install: vi.fn(),
}));
vi.mock("node:child_process", async (original) => ({
  ...(await original<typeof import("node:child_process")>()),
  execFileSync: execute,
  spawnSync: install,
}));

beforeEach(() => vi.resetAllMocks());

it("creates a private repo with exact versions even when Adapter exports hide package.json", async () => {
  execute.mockReturnValue("");
  install.mockImplementation((_bin, _args, { cwd }) => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(cwd, "package.json"), "utf8"),
    );
    for (const target of ["claude", "codex"])
      expect(manifest.dependencies["ai-jue-adapter-" + target]).toMatch(
        /^\d+\.\d+\.\d+$/,
      );
    return { status: 0 };
  });
  await expect(
    createRepository("example/skills", ["claude", "codex"], undefined, []),
  ).resolves.toBe("https://github.com/example/skills.git");
  expect(install).toHaveBeenCalledOnce();
  expect(execute).toHaveBeenCalledWith(
    "gh",
    expect.arrayContaining(["--private", "--push"]),
    expect.anything(),
  );
});

it("stops before GitHub creation when global ignores omit the lockfile", async () => {
  execute.mockImplementation((_bin, args) =>
    args.includes("ls-files") ? "package-lock.json\0" : "",
  );
  install.mockReturnValue({ status: 0 });
  await expect(createRepository("example/skills", ["claude"], undefined, []))
    .rejects.toThrow(/Git excluded/);
  expect(execute.mock.calls.some(([bin]) => bin === "gh")).toBe(false);
});

it("prepares main before calling GitHub even when Git lacks init -b", async () => {
  const { execFileSync: realExec } = await vi.importActual<typeof import("node:child_process")>("node:child_process");
  install.mockImplementation((_bin, _args, { cwd }) => {
    fs.writeFileSync(path.join(cwd, "package-lock.json"), "{}");
    return { status: 0 };
  });
  let branch: string | undefined;
  execute.mockImplementation((bin, args: string[], options) => {
    if (bin === "gh") {
      const cwd = args[args.indexOf("--source") + 1];
      branch = realExec("git", ["symbolic-ref", "HEAD"], { cwd, encoding: "utf8" }).trim();
      return "";
    }
    if (args.includes("init") && (args.includes("-b") || args.some(a => a.startsWith("--initial-branch"))))
      throw Error("unsupported initial branch option");
    return realExec(bin, [
      "-c", "init.defaultBranch=other", "-c", "commit.gpgSign=false",
      "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", ...args,
    ], options);
  });
  await createRepository("example/skills", ["codex"], undefined, []);
  expect(branch).toBe("refs/heads/main");
});
