import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BuiltinAdapterBootstrap } from "../src/builtin-adapter-bootstrap";
import { loadAdapterCatalog } from "../src/adapter-discovery";
import { lockedPackages } from "../src/frozen";
import { execFileSync } from "node:child_process";
import { skillDirectory, targetName, resolvePersonalSyncTarget, loadFrozenPersonalSyncCatalog, resolveFrozenPersonalSyncTarget, frozenRenderReport, formatFrozenRenderReport, parseFrozenRenderReport, verifyFrozenRenderCatalog, type Target } from "../src/personal-sync/skills";

// Real package resolution and guarded Extension loading; no loader mocks or
// native user files. The synthetic roots deliberately differ from defaults.
const layouts = [
  { id: "codex", user: ".agents/skills" },
  { id: "grok", user: ".fixture-grok/skills" },
  { id: "neutral", user: ".neutral/skills" },
  { id: "unexpected", user: ".unexpected/skills" },
  { id: "same-root", user: ".agents/skills" },
  { id: "categorized", user: ".categorized/skills", categorized: true },
  { id: "project-only" },
];

let root: string;
let composition: BuiltinAdapterBootstrap[];
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-personal-layout-"));
  composition = layouts.map(({ id, user, categorized }) => {
    const packageName = `jue-layout-fixture-${id}`;
    const directory = path.join(root, "node_modules", packageName);
    const skillRoots = { project: "skills", ...(user ? { user } : {}), ...(categorized ? { categorized } : {}) };
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "package.json"), JSON.stringify({
      name: packageName, version: "1.0.0", main: "index.cjs",
      peerDependencies: { "ai-jue-core": "^3.0.0" },
    }));
    fs.writeFileSync(path.join(directory, "index.cjs"), `module.exports.default = { adapters: [{
      id: ${JSON.stringify(id)},
      capabilities: { rules: "unsupported", commands: "unsupported", skills: "supported", agents: "unsupported", hooks: "unsupported", mcp: "unsupported" },
      supportedScopes: ${JSON.stringify(user ? ["project", "user"] : ["project"])},
      metadata: { artifacts: [{ id: "project" }], defaultArtifact: "project", skillRoots: ${JSON.stringify(skillRoots)} },
      read: async ({ artifactRoot, scope }) => {
        const fs = require("node:fs"), path = require("node:path");
        const root = path.join(artifactRoot, ${JSON.stringify(skillRoots)}[scope]);
        const skills = {};
        for (const name of fs.readdirSync(root)) {
          const content = fs.readFileSync(path.join(root, name, "SKILL.md"), "utf8");
          skills[name] = { content };
          const attachment = path.join(root, name, "assets", "blob.bin");
          if (fs.existsSync(attachment)) skills[name].assets = { "blob.bin": { encoding: "base64", content: fs.readFileSync(attachment).toString("base64") } };
        }
        if (${JSON.stringify(id)} === "unexpected") skills.unrequested = { content: "# Unrequested fixture" };
        return { skills };
      }, write: async () => [],
      confirm: async () => ({ target: ${JSON.stringify(id)}, status: "unconfirmed" }),
    }] };`);
    return { packageName, inventoryId: id, autoInstall: false, aliases: [id], discovery: [], inventoryDiscovery: [], skillRoots: [skillRoots] };
  });
});
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

// Current Target type excludes external identities; this cast is restricted to
// the direct layout controls, not the target-selection regression assertions.
const directory = (id: string, selected = composition) => skillDirectory(id as Target, root, "user", selected);

describe("Personal Sync host composition parity", () => {
  it("loads each real fixture package through the host and uses its declared root", () => {
    expect(directory("codex")).toBe(".agents/skills");
    expect(directory("grok")).toBe(".fixture-grok/skills");
    expect(directory("neutral")).toBe(".neutral/skills");
  });
  it("rejects missing and categorized user layouts", () => {
    expect(() => directory("project-only")).toThrow("Adapter does not support user scope: project-only");
    expect(() => directory("categorized")).toThrow("Expected a flat skill directory");
  });
  it("allows an explicit installed package with an empty Host composition", () => {
    expect(directory("jue-layout-fixture-neutral", [])).toBe(".neutral/skills");
  });
  it("preserves a selected identity with a distinct physical root", () => {
    expect(directory(targetName("grok", root, composition))).toBe(directory("grok"));
  });
  it("allows a validated external identity to reach the same layout resolver", () => {
    expect(directory(targetName("neutral", root, composition))).toBe(directory("neutral"));
  });
});

describe("resolved catalog identity contract", () => {
  const catalog = (selected = composition) => loadAdapterCatalog(selected.map(entry => entry.packageName), root);

  it("resolves external identities and package selectors without rewriting Grok", () => {
    const selected = catalog();
    expect(resolvePersonalSyncTarget(selected, "grok")).toEqual({
      id: "grok", selection: "jue-layout-fixture-grok", directory: ".fixture-grok/skills",
    });
    expect(resolvePersonalSyncTarget(selected, "jue-layout-fixture-neutral")).toEqual({
      id: "neutral", selection: "jue-layout-fixture-neutral", directory: ".neutral/skills",
    });
  });
  it("preserves distinct identities even when their physical roots coincide", () => {
    const selected = catalog();
    const a = resolvePersonalSyncTarget(selected, "codex");
    const b = resolvePersonalSyncTarget(selected, "same-root");
    expect(a.directory).toBe(b.directory);
    expect(a.id).not.toBe(b.id);
    expect(a.selection).not.toBe(b.selection);
  });
  it("rejects an installed but unselected package and an explicitly empty catalog", () => {
    const selected = catalog(composition.filter(entry => entry.inventoryId === "codex"));
    expect(() => resolvePersonalSyncTarget(selected, "jue-layout-fixture-neutral")).toThrow("Unknown selected Adapter");
    expect(() => resolvePersonalSyncTarget(catalog([]), "neutral")).toThrow("Unknown selected Adapter");
  });
  it("rejects unavailable user scope and categorized layouts", () => {
    const selected = catalog();
    expect(() => resolvePersonalSyncTarget(selected, "project-only")).toThrow("does not support user scope");
    expect(() => resolvePersonalSyncTarget(selected, "categorized")).toThrow("Expected a flat skill directory");
  });
});

describe("init user inventory uses the selected host", () => {
  async function inventory(from: string, selected = composition) {
    const { handler } = await import("../src/commands/init");
    const home = path.join(root, "home");
    for (const [dir, name] of [[".agents/skills", "codex-only"], [".fixture-grok/skills", "grok-only"], [".neutral/skills", "neutral-only"]]) {
      const skill = path.join(home, dir, name);
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "SKILL.md"), "# Synthetic fixture");
    }
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      await handler({ _: [], $0: "jue", from, scope: "user", "dry-run": true }, { composition: selected });
      return JSON.parse(String(stdout.mock.calls.at(-1)?.[0]));
    } finally {
      stdout.mockRestore(); homedir.mockRestore(); cwd.mockRestore();
    }
  }
  it("lists the replacement Grok root rather than the Codex root", async () => {
    expect(await inventory("grok")).toEqual(["grok-only"]);
  });
  it("lists a selected third-party identity and its package selector", async () => {
    expect(await inventory("neutral")).toEqual(["neutral-only"]);
    expect(await inventory("jue-layout-fixture-neutral")).toEqual(["neutral-only"]);
  });
  it("resolves explicitly selected packages without falling back to defaults", async () => {
    const onlyCodex = composition.filter(entry => entry.inventoryId === "codex");
    await expect(inventory("jue-layout-fixture-neutral", onlyCodex)).resolves.toEqual(["neutral-only"]);
    await expect(inventory("jue-layout-fixture-codex", [])).resolves.toEqual(["codex-only"]);
  });
});


describe("selected capture uses the selected host", () => {
  async function preview(from: string, selected = composition) {
    const { handler } = await import("../src/commands/init");
    const home = path.join(root, "home");
    for (const dir of [".fixture-grok/skills", ".neutral/skills"]) {
      const skill = path.join(home, dir, "chosen");
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "SKILL.md"), "# Selected fixture");
      const neighbor = path.join(home, dir, "neighbor");
      fs.mkdirSync(neighbor, { recursive: true });
      fs.writeFileSync(path.join(neighbor, "SKILL.md"), "# Neighbor");
    }
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      await handler({ _: [], $0: "jue", from, scope: "user", skill: ["chosen"], destination: "user", "dry-run": true }, { composition: selected });
      expect(fs.existsSync(path.join(home, ".agents"))).toBe(false);
      return JSON.parse(String(stdout.mock.calls.at(-1)?.[0]));
    } finally {
      stdout.mockRestore(); homedir.mockRestore(); cwd.mockRestore();
    }
  }
  it("captures from replacement Grok's declared layout", async () => {
    expect(await preview("grok")).toEqual({ destination: "user", files: [".agents/skills/chosen/SKILL.md"], conflicts: [] });
  });
  it("captures from a third-party package selector", async () => {
    expect(await preview("jue-layout-fixture-neutral")).toEqual({ destination: "user", files: [".agents/skills/chosen/SKILL.md"], conflicts: [] });
  });
  it("resolves an explicit package and empty composition", async () => {
    await expect(preview("jue-layout-fixture-neutral", composition.filter(entry => entry.inventoryId === "codex")))
      .resolves.toEqual({ destination: "user", files: [".agents/skills/chosen/SKILL.md"], conflicts: [] });
    await expect(preview("jue-layout-fixture-grok", [])).resolves.toEqual({ destination: "user", files: [".agents/skills/chosen/SKILL.md"], conflicts: [] });
  });
});

describe("exact capture selection", () => {
  async function perform(id: string, dryRun: boolean) {
    const { capture } = await import("../src/personal-sync/skills");
    const home = path.join(root, "home");
    const destination = path.join(root, "destination");
    const selected = path.join(home, "." + id, "skills", "chosen");
    const neighbor = path.join(home, "." + id, "skills", "neighbor");
    fs.mkdirSync(path.join(selected, "assets"), { recursive: true });
    fs.mkdirSync(neighbor, { recursive: true });
    fs.mkdirSync(destination, { recursive: true });
    const bytes = Buffer.from([0, 255, 1, 128]);
    fs.writeFileSync(path.join(selected, "SKILL.md"), "# Chosen fixture");
    fs.writeFileSync(path.join(selected, "assets", "blob.bin"), bytes);
    fs.writeFileSync(path.join(neighbor, "SKILL.md"), "# Neighbor fixture");
    const result = await capture(home, "jue-layout-fixture-" + id, ["chosen"], destination, dryRun, root, "user", composition);
    return { result, home, destination, bytes };
  }
  it("actually writes the selected external skill and its binary attachment, not its neighbor", async () => {
    const { destination, home, bytes } = await perform("neutral", false);
    const target = path.join(destination, ".agents", "skills");
    expect(fs.readFileSync(path.join(target, "chosen", "SKILL.md"), "utf8")).toContain("# Chosen fixture");
    expect(fs.readFileSync(path.join(target, "chosen", "assets", "blob.bin"))).toEqual(bytes);
    expect(fs.existsSync(path.join(target, "neighbor"))).toBe(false);
    expect(fs.readFileSync(path.join(home, ".neutral", "skills", "neighbor", "SKILL.md"), "utf8")).toBe("# Neighbor fixture");
  });
  it.each([true, false])("rejects unexpected Adapter results before writing (dryRun=%s)", async (dryRun) => {
    await expect(perform("unexpected", dryRun)).rejects.toThrow("Unexpected Adapter skill");
    expect(fs.existsSync(path.join(root, "destination", ".agents"))).toBe(false);
  });
});

describe("sync directory selection boundary", () => {
  it("resolves an installed external package omitted from the selected composition", () => {
    expect(directory("jue-layout-fixture-neutral", composition.filter(entry => entry.inventoryId === "codex"))).toBe(".neutral/skills");
  });
  it("resolves an explicit package selector with an empty composition", () => {
    expect(directory("jue-layout-fixture-neutral", [])).toBe(".neutral/skills");
  });
  it("resolves a selected external package without rewriting its declared layout", () => {
    expect(directory("jue-layout-fixture-neutral")).toBe(".neutral/skills");
    expect(directory("grok")).toBe(".fixture-grok/skills");
  });
});

describe("personal render explicit artifact handoff", () => {
  it("preserves the public selected-skill option guard", async () => {
    const { handler } = await import("../src/commands/apply");
    await expect(handler({ _: [], $0: "jue", scope: "user", artifact: "project", adapter: ["grok"], skill: ["chosen"], "dry-run": true }, { composition, userHome: root })).rejects.toThrow("Select skills separately");
  });
  it("does not route a selected Grok render through the public selected-skill option guard", async () => {
    const { handler } = await import("../src/commands/apply");
    const home = path.join(root, "home");
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(root, "jue.config.js"), 'module.exports = { extensions: ["jue-layout-fixture-grok"], skills: { chosen: { content: "# Chosen fixture" } } };');
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const oldExit = process.exitCode;
    try {
      await handler({ _: [], $0: "jue", config: root, scope: "user", artifact: "project", adapter: ["grok"], "dry-run": true }, { composition, personalSkillsOnly: true, renderNames: ["chosen"], userHome: home });
      expect(process.exitCode ?? 0).toBe(0);
      expect(fs.readdirSync(home)).toEqual([]);
    } finally {
      process.exitCode = oldExit;
      cwd.mockRestore();
    }
  });
});

describe("frozen render selector transport", () => {
  it("preserves distinct identities and scoped package selectors", async () => {
    const { renderTargetSelectors } = await import("../src/personal-sync/render");
    expect(renderTargetSelectors("grok,codex,@fixture/adapter#neutral")).toEqual(["grok", "codex", "@fixture/adapter#neutral"]);
  });
  it("rejects empty selector entries instead of defaulting to other targets", async () => {
    const { renderTargetSelectors } = await import("../src/personal-sync/render");
    for (const raw of ["", "grok,", ",codex", "grok, ,codex"]) expect(() => renderTargetSelectors(raw)).toThrow();
  });
});

describe("bind host preflight", () => {
  for (const selected of ["empty", "other"] as const) {
    it("rejects " + selected + " host selection before initializing runtime", async () => {
      const { handler } = await import("../src/commands/init");
      const home = path.join(root, "bind-home");
      fs.mkdirSync(home);
      const runtime = path.join(home, ".ai-jue");
      const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
      const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
      vi.stubEnv("JUE_HOME", runtime);
      try {
        await expect(handler({
          _: [], $0: "jue", adapter: ["codex"],
          "sync-repo": path.join(root, "absent-repository"),
        }, { composition: selected === "empty" ? [] : composition.filter(entry => entry.inventoryId === "neutral") }))
          .rejects.toThrow(/Cannot find module|Unknown selected Adapter/);
        expect(fs.existsSync(runtime)).toBe(false);
      } finally {
        cwd.mockRestore();
        homedir.mockRestore();
        vi.unstubAllEnvs();
      }
    });
  }
});

describe("repository manifest from selected Host", () => {
  it("uses the actual selected fixture packages, not an official prefix", async () => {
    const { preparePersonalRepositoryConfig } = await import("../src/personal-sync/create-repository");
    const result = preparePersonalRepositoryConfig(["grok", "neutral"], root, composition);
    expect(result.dependencies).toEqual({
      "jue-layout-fixture-grok": "1.0.0", "jue-layout-fixture-neutral": "1.0.0",
    });
    expect(Object.keys(result.config.targets)).toEqual(["jue-layout-fixture-grok", "jue-layout-fixture-neutral"]);
  });
  it("preserves distinct selected identities on a shared physical root", async () => {
    const { preparePersonalRepositoryConfig } = await import("../src/personal-sync/create-repository");
    const result = preparePersonalRepositoryConfig(["codex", "same-root", "codex"], root, composition);
    expect(Object.keys(result.config.targets)).toEqual(["jue-layout-fixture-codex", "jue-layout-fixture-same-root"]);
    expect(Object.keys(result.dependencies)).toEqual(["jue-layout-fixture-codex", "jue-layout-fixture-same-root"]);
  });
  it("keeps an explicitly selected Adapter when the Host composition is empty", async () => {
    const { preparePersonalRepositoryConfig } = await import("../src/personal-sync/create-repository");
    const result = preparePersonalRepositoryConfig(["jue-layout-fixture-neutral"], root, []);
    expect(result.dependencies).toEqual({ "jue-layout-fixture-neutral": "1.0.0" });
  });
});

describe("bind private source handoff", () => {
  it("passes the exact selected capture source and Host to repository creation", async () => {
    const { bind } = await import("../src/personal-sync/index");
    const repo = await import("../src/personal-sync/create-repository");
    const stop = new Error("fixture stop before repository side effects");
    const create = vi.spyOn(repo, "createRepository").mockRejectedValue(stop);
    const home = path.join(root, "bind-source-home");
    fs.mkdirSync(home);
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
    vi.stubEnv("JUE_HOME", path.join(home, ".ai-jue"));
    try {
      await expect(bind({
        _: [], $0: "jue", adapter: ["codex"], from: "grok",
        skill: ["review"], "create-private": "example/fixture",
      }, composition)).rejects.toThrow(stop.message);
      expect(create).toHaveBeenCalledOnce();
      expect(create).toHaveBeenCalledWith("example/fixture", ["jue-layout-fixture-codex"], "grok", ["review"], root, composition);
    } finally {
      create.mockRestore();
      cwd.mockRestore();
      homedir.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

describe("successful bind persisted identity", () => {
  for (const id of ["grok", "neutral"]) {
    it("persists the exact trusted selector for " + id, async () => {
      const { bind, inspectSync } = await import("../src/personal-sync/index");
      const { git } = await import("../src/personal-sync/git");
      const home = path.join(root, "persisted-bind-home");
      const runtime = path.join(home, ".ai-jue");
      const bare = path.join(root, "fixture.git");
      const seed = path.join(root, "seed");
      fs.mkdirSync(home);
      fs.mkdirSync(bare);
      fs.mkdirSync(seed);
      git(bare, "init", "--bare", "--initial-branch=main");
      git(seed, "init", "--initial-branch=main");
      git(seed, "-c", "user.name=Jue Fixture", "-c", "user.email=fixture@example.invalid",
        "commit", "--allow-empty", "-m", "fixture");
      git(seed, "push", bare, "main");
      const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
      const homedir = vi.spyOn(os, "homedir").mockReturnValue(home);
      vi.stubEnv("JUE_HOME", runtime);
      try {
        await bind({ _: [], $0: "jue", adapter: [id], "sync-repo": bare }, composition);
        // Read through the production authenticated path resolver; macOS temp paths may be aliases.
        const state = inspectSync(false);
        expect(state.status).toBe("bound");
        if (!("targets" in state)) throw new Error("Expected an authenticated binding");
        expect(state.targets).toEqual(["jue-layout-fixture-" + id]);
        expect(fs.existsSync(path.join(home, directory(id)))).toBe(false);
      } finally {
        cwd.mockRestore();
        homedir.mockRestore();
        vi.unstubAllEnvs();
      }
    });
  }
});

// Synthetic committed lock metadata; actual npm archives are a separate gate.
describe("frozen adapter catalog verification", () => {
  const grok = "jue-layout-fixture-grok", neutral = "jue-layout-fixture-neutral";
  function commitLock(version = "1.0.0", extensions = [grok, neutral]) {
    root = fs.realpathSync(root);
    const dependencies = { [grok]: "1.0.0", [neutral]: "1.0.0" };
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ dependencies }));
    fs.writeFileSync(path.join(root, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: {
      "": { dependencies },
      ["node_modules/" + grok]: { version: "1.0.0", integrity: "sha512-YQ==" },
      ["node_modules/" + neutral]: { version, integrity: "sha512-YQ==" },
    } }));
    fs.writeFileSync(path.join(root, "jue.config.js"), `module.exports = { extensions: ${JSON.stringify(extensions)} };`);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
    git("init"); git("add", "package.json", "package-lock.json", "jue.config.js");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "fixture");
  }
  it("accepts a declared locked external Adapter", () => {
    commitLock();
    const catalog = loadAdapterCatalog([grok, neutral], root, { checkPackage: lockedPackages(root) });
    expect(resolvePersonalSyncTarget(catalog, neutral).directory).toBe(".neutral/skills");
  });
  // A frozen sync binding is an exact package identity, not an interactive
  // ordered selection. A new colliding provider must never migrate it.
  it.each([[grok, neutral], [neutral, grok]])(
    "rejects locked duplicate Adapter IDs in declared order %s, %s",
    async (first, second) => {
      commitLock("1.0.0", [first, second]);
      const entry = path.join(root, "node_modules", neutral, "index.cjs");
      const source = fs.readFileSync(entry, "utf8");
      expect(source).toContain('id: "neutral"');
      fs.writeFileSync(entry, source.replace('id: "neutral"', 'id: "grok"'));
      const home = path.join(root, "home");
      const original = path.join(home, ".fixture-grok/skills/chosen/SKILL.md");
      fs.mkdirSync(path.dirname(original), { recursive: true });
      fs.writeFileSync(original, "# Preserve bound fixture");
      await expect(loadFrozenPersonalSyncCatalog(root)).rejects.toThrow("Duplicate Adapter ID");
      expect(() => loadAdapterCatalog([first, second], root, { checkPackage: lockedPackages(root) }))
        .toThrow("Duplicate Adapter ID");
      expect(fs.readFileSync(original, "utf8")).toBe("# Preserve bound fixture");
      expect(fs.existsSync(path.join(home, ".neutral"))).toBe(false);
    },
  );
  it("does not let a render report substitute a different locked package for a bound target", () => {
    commitLock();
    const entry = path.join(root, "node_modules", neutral, "index.cjs");
    const source = fs.readFileSync(entry, "utf8");
    expect(source).toContain('id: "neutral"');
    fs.writeFileSync(entry, source.replace('id: "neutral"', 'id: "grok"'));
    const replacement = { packages: [neutral], directories: { [grok]: ".neutral/skills" } };
    expect(() => parseFrozenRenderReport(formatFrozenRenderReport(replacement), [grok]))
      .toThrow("does not match bound Adapter identities");
    const forged = { packages: [grok, neutral], directories: { [grok]: ".neutral/skills" } };
    const parsed = parseFrozenRenderReport(formatFrozenRenderReport(forged), [grok]);
    expect(() => verifyFrozenRenderCatalog(root, [grok], parsed)).toThrow("Frozen Adapter layout changed");
  });
  it("rejects a mismatched lock before importing any selected Extension", () => {
    commitLock("2.0.0");
    fs.writeFileSync(path.join(root, "node_modules", grok, "index.cjs"), "throw new Error('fixture imported before lock verification')");
    expect(() => loadAdapterCatalog([grok, neutral], root, { checkPackage: lockedPackages(root) })).toThrow("Frozen npm dependency mismatch for " + neutral);
  });
  it("uses the declared frozen catalog for canonical persisted targets only", async () => {
    commitLock("1.0.0", [neutral]);
    fs.writeFileSync(path.join(root, "node_modules", grok, "index.cjs"), "throw new Error('undeclared fixture imported')");
    const catalog = await loadFrozenPersonalSyncCatalog(root);
    expect(resolveFrozenPersonalSyncTarget(catalog, neutral).directory).toBe(".neutral/skills");
    const report = frozenRenderReport(catalog, [neutral]);
    const line = formatFrozenRenderReport(report);
    expect(parseFrozenRenderReport("fixture log\n" + line + "\n", [neutral])).toEqual(report);
    expect(() => parseFrozenRenderReport("fixture log", [neutral])).toThrow("Missing or ambiguous");
    expect(() => parseFrozenRenderReport(line + "\n" + line, [neutral])).toThrow("Missing or ambiguous");
    expect(() => parseFrozenRenderReport(line, [grok])).toThrow("does not match bound Adapter identities");
    expect(() => parseFrozenRenderReport("JUE_FROZEN_CATALOG=invalid", [neutral])).toThrow("Invalid frozen render catalog report");
    expect(verifyFrozenRenderCatalog(root, [neutral], { ...report, packages: [neutral, grok] }).packageNames()).toEqual([neutral]);
    expect(() => verifyFrozenRenderCatalog(root, [neutral], { ...report, directories: { [neutral]: ".other/skills" } })).toThrow("Frozen Adapter layout changed");
    expect(() => resolveFrozenPersonalSyncTarget(catalog, grok)).toThrow("Unknown selected Adapter");
    expect(() => resolveFrozenPersonalSyncTarget(catalog, "neutral")).toThrow("Expected canonical bound Adapter identity");
    const { capture } = await import("../src/personal-sync/skills");
    const home = path.join(root, "home"), destination = path.join(root, "destination");
    const skill = path.join(home, ".neutral/skills/chosen");
    fs.mkdirSync(skill, { recursive: true }); fs.mkdirSync(destination);
    fs.writeFileSync(path.join(skill, "SKILL.md"), "# Frozen external fixture");
    await capture(home, neutral, ["chosen"], destination, false, root, "user", [], catalog);
    expect(fs.readFileSync(path.join(destination, ".agents/skills/chosen/SKILL.md"), "utf8")).toContain("# Frozen external fixture");
  });
  it("does not fall back to installed packages when the frozen declaration is empty", async () => {
    commitLock("1.0.0", []);
    await expect(loadFrozenPersonalSyncCatalog(root)).rejects.toThrow("Declare the required npm packages");
  });
  it("rejects a changed configuration before evaluating it", async () => {
    commitLock();
    fs.writeFileSync(path.join(root, "jue.config.js"), "throw new Error('unreviewed fixture evaluated')");
    await expect(loadFrozenPersonalSyncCatalog(root)).rejects.toThrow("Frozen input must match");
  });
  it("rejects an uncommitted lock", () => {
    commitLock();
    fs.appendFileSync(path.join(root, "package-lock.json"), "\n");
    expect(() => loadAdapterCatalog([grok], root, { checkPackage: lockedPackages(root) })).toThrow("Frozen input must match");
  });
});
