import fs from "node:fs";
import path from "node:path";
import { expect, it, vi } from "vitest";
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

it("creates a private repo with exact versions even when Adapter exports hide package.json", async () => {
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
