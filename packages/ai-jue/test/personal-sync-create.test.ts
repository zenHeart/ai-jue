import fs from "node:fs";
import os from "node:os";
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

it("fails before npm or GitHub when an explicitly selected Adapter is unavailable", async () => {
  execute.mockReturnValue("");
  install.mockReturnValue({ status: 0 });
  await expect(createRepository("example/skills", ["codex"], undefined, [], __dirname, []))
    .rejects.toThrow(/Cannot find module|Unknown selected Adapter/);
  expect(install).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});

it("captures only the selected source using the same Host as the manifest", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-create-source-fixture-"));
  const home = path.join(root, "home");
  const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
  try {
    const composition = ["codex", "grok"].map(id => {
      const packageName = "jue-create-fixture-" + id;
      const packageDir = path.join(root, "node_modules", packageName);
      const user = "." + id + "-fixture/skills";
      const skill = path.join(home, user, "review");
      fs.mkdirSync(packageDir, { recursive: true });
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "SKILL.md"), "---\nname: review\ndescription: Neutral fixture\n---\n" + id + "-source-marker\n");
      fs.writeFileSync(path.join(packageDir, "package.json"), JSON.stringify({
        name: packageName, version: "1.0.0", main: "index.cjs",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }));
      fs.writeFileSync(path.join(packageDir, "index.cjs"), `module.exports.default = { adapters: [{
        id: ${JSON.stringify(id)},
        capabilities: { rules: "unsupported", commands: "unsupported", skills: "supported", agents: "unsupported", hooks: "unsupported", mcp: "unsupported" },
        supportedScopes: ["user"],
        metadata: { artifacts: [{ id: "project" }], defaultArtifact: "project", skillRoots: { user: ${JSON.stringify(user)} } },
        read: async ({ artifactRoot }) => ({ skills: { review: { content: require("node:fs").readFileSync(require("node:path").join(artifactRoot, ${JSON.stringify(user)}, "review", "SKILL.md"), "utf8") } } }),
        write: async () => [],
        confirm: async () => ({ target: ${JSON.stringify(id)}, status: "unconfirmed" }),
      }] };`);
      return { packageName, inventoryId: id, autoInstall: false, aliases: [id], discovery: [], inventoryDiscovery: [], skillRoots: [{ user }] };
    });
    execute.mockReturnValue("");
    install.mockImplementation((_bin, _args, { cwd }) => {
      const manifest = JSON.parse(fs.readFileSync(path.join(cwd, "package.json"), "utf8"));
      expect(manifest.dependencies).toEqual({ "jue-create-fixture-codex": "1.0.0" });
      const content = fs.readFileSync(path.join(cwd, ".agents", "skills", "review", "SKILL.md"), "utf8");
      expect(content).toContain("grok-source-marker");
      expect(content).not.toContain("codex-source-marker");
      return { status: 0 };
    });
    await expect(createRepository("example/skills", ["codex"], "grok", ["review"], root, composition))
      .resolves.toBe("https://github.com/example/skills.git");
    expect(install).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith("gh", expect.arrayContaining(["--private"]), expect.anything());
  } finally {
    homedir.mockRestore();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
