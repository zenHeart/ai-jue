import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handler, runExtensionDiagnostics, runProjectLinkDiagnostics } from "../../src/commands/inspect";
import { initI18n } from "../../src/i18n";
import { logger } from "../../src/logger";
import { createTempProject } from "../helpers/temp-project";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../../src/builtin-adapter-bootstrap";

const CLAUDE_ADAPTER = "ai-jue-adapter-claude";
const OPENCLAW_ADAPTER = "ai-jue-adapter-openclaw";
const HOST_CORE_VERSION = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "packages", "ai-jue-core", "package.json"), "utf8"),
).version as string;

const originalCwd = process.cwd();
const tempDirs: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-inspect-"));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = 0;
  delete (globalThis as { __JUE_INSPECT_CONFIG_GUARD_IMPORTED__?: unknown }).__JUE_INSPECT_CONFIG_GUARD_IMPORTED__;
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("runProjectLinkDiagnostics", () => {
  it("returns RFC-0004 findings for a degraded checkout file", () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, ".grok", "skills"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".grok", "skills", "demo"),
      "../../.agents/skills/demo",
    );

    expect(runProjectLinkDiagnostics(root)).toEqual([
      expect.objectContaining({
        code: "symlink-checkout-degraded",
        path: ".grok/skills/demo",
      }),
    ]);
  });
});

describe("runExtensionDiagnostics", () => {
  it("reports the loaded Adapter's id and capability-support levels for a real Extension", async () => {
    const diagnostics = await runExtensionDiagnostics(CLAUDE_ADAPTER);
    expect(diagnostics.issues).toEqual([]);
    expect(diagnostics.adapters).toEqual([
      {
        id: "claude-code",
        capabilities: {
          rules: "supported",
          commands: "supported",
          skills: "supported",
          agents: "supported",
          hooks: "supported",
          mcp: "supported",
        },
        metadata: {
          aliases: ["claude", "claude-code"],
          configKey: "claude",
          defaultArtifact: "project",
          artifacts: [
            { id: "project", aliases: ["workspace", "auto"] },
            { id: "plugin", aliases: ["bundle", "compatible-bundle"] },
          ],
          skillRoots: { project: ".claude/skills", user: ".claude/skills" },
          discovery: [".claude", "CLAUDE.md"],
          inventoryDiscovery: [".claude", "CLAUDE.md", ".claude.json"],
        },
      },
    ]);
    expect(diagnostics.applyReadiness).toBeUndefined();
  });

  it("reports metadata issues without attempting to load, when the package is invalid", async () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "broken", main: "index.js" }));
    const diagnostics = await runExtensionDiagnostics(root, { cwd: root });
    expect(diagnostics.issues.length).toBeGreaterThan(0);
    expect(diagnostics.adapters).toEqual([]);
  });

  it("reports apply-readiness against a real project directory when an applyCheck is supplied", async () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, ".claude"), { recursive: true });
    const diagnostics = await runExtensionDiagnostics(CLAUDE_ADAPTER, {
      applyCheck: {
        canonical: { commands: { demo: { description: "d", content: "c" } } } as any,
        artifactRoot: root,
      },
    });
    expect(diagnostics.applyReadiness).toMatchObject({ adapterId: "claude-code", status: "pending", pendingCount: 1 });

    // A second check after nothing has actually been applied still reports pending.
    const second = await runExtensionDiagnostics(CLAUDE_ADAPTER, {
      applyCheck: {
        canonical: { commands: { demo: { description: "d", content: "c" } } } as any,
        artifactRoot: root,
      },
    });
    expect(second.applyReadiness?.status).toBe("pending");
  });

  it("uses configured scope and artifact kind while keeping both roots read-only", async () => {
    const projectDirectory = tempDir();
    const userHome = tempDir();
    const diagnostics = await runExtensionDiagnostics(CLAUDE_ADAPTER, {
      applyCheck: {
        canonical: { commands: { demo: { description: "d", content: "c" } } } as any,
        config: {
          targets: {
            claude: { scope: "user", artifact: "project" },
          },
        } as any,
        projectDirectory,
        userHome,
      },
    });

    expect(diagnostics.applyReadiness).toMatchObject({
      adapterId: "claude-code",
      scope: "user",
      artifactKind: "project",
      status: "pending",
    });
    expect(fs.readdirSync(projectDirectory)).toEqual([]);
    expect(fs.readdirSync(userHome)).toEqual([]);
  });

  it("uses the apply-equivalent writer context for compatible bundles", async () => {
    const root = tempDir();
    const config = {
      presets: ["team"],
      targets: { openclaw: { artifact: "compatible-bundle" } },
      tools: { openclaw: { bundleAdapter: "ai-jue-adapter-claude" } },
    } as any;
    const diagnostics = await runExtensionDiagnostics(OPENCLAW_ADAPTER, {
      applyCheck: {
        canonical: { commands: { demo: { content: "Demo command" } } } as any,
        config,
        projectDirectory: root,
        artifactRoot: root,
      },
    });

    expect(diagnostics.applyReadiness).toMatchObject({
      adapterId: "openclaw",
      artifactKind: "compatible-bundle",
      status: "pending",
    });
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it("resolves relative bundle Adapters from the diagnostics cwd", async () => {
    const root = tempDir();
    const claudePackage = path.join(process.cwd(), "packages", "ai-jue-adapter-claude");
    const config = {
      presets: ["team"],
      targets: { openclaw: { artifact: "compatible-bundle" } },
      tools: { openclaw: { bundleAdapter: "./" } },
    } as any;
    const diagnostics = await runExtensionDiagnostics(OPENCLAW_ADAPTER, {
      cwd: claudePackage,
      applyCheck: {
        canonical: { commands: { demo: { content: "Demo command" } } } as any,
        config,
        projectDirectory: root,
        artifactRoot: root,
      },
    });

    expect(diagnostics.applyReadiness).toMatchObject({
      adapterId: "openclaw",
      artifactKind: "compatible-bundle",
      status: "pending",
    });
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it("reports incompatible package identity without importing or calling write", async () => {
    const root = tempDir();
    const sideEffectPath = path.join(root, "should-not-exist.txt");
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "jue-extension-incompatible",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^1.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(root, "index.js"),
      `require("fs").writeFileSync(${JSON.stringify(sideEffectPath)}, "ran");`,
    );

    const diagnostics = await runExtensionDiagnostics(root, {
      cwd: root,
      applyCheck: {
        canonical: {} as any,
        artifactRoot: root,
      },
    });

    expect(diagnostics).toMatchObject({
      name: "jue-extension-incompatible",
      version: "1.0.0",
      peerRange: "^1.0.0",
      hostCoreVersion: HOST_CORE_VERSION,
      adapters: [],
    });
    expect(diagnostics.issues).toEqual([
      expect.objectContaining({ code: "incompatible-peer-dependency" }),
    ]);
    expect(diagnostics.applyReadiness).toBeUndefined();
    expect(fs.existsSync(sideEffectPath)).toBe(false);
  });
});

describe("inspect handler configuration failures", () => {
  it("fails closed without loading the Extension or echoing secrets", async () => {
    await initI18n("en");
    const root = createTempProject("jue-inspect-config-");
    tempDirs.push(root);
    const extensionRoot = tempDir();
    const importSignal = "__JUE_INSPECT_CONFIG_GUARD_IMPORTED__";
    const secret = "fake-secret-value-test-fixture";
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = () => { throw new Error(${JSON.stringify(secret)}); };\n`,
    );
    fs.writeFileSync(
      path.join(extensionRoot, "package.json"),
      JSON.stringify({
        name: "jue-extension-config-guard",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(extensionRoot, "index.js"),
      `globalThis[${JSON.stringify(importSignal)}] = true;\n` +
        `module.exports.default = { adapters: [] };\n`,
    );
    const errors: string[] = [];
    vi.spyOn(logger, "error").mockImplementation((message) => {
      errors.push(String(message));
    });
    process.chdir(root);

    await handler({ extension: extensionRoot, diagnostics: true } as any);

    expect(process.exitCode).toBe(1);
    expect(errors.join("\n")).not.toContain(secret);
    expect((globalThis as { __JUE_INSPECT_CONFIG_GUARD_IMPORTED__?: unknown }).__JUE_INSPECT_CONFIG_GUARD_IMPORTED__).toBeUndefined();
    expect(fs.readdirSync(root).sort()).toEqual([".git", "jue.config.js"]);
  });
});

describe("inspect host composition", () => {
  const neutral = {
    ...BUILTIN_ADAPTER_BOOTSTRAP[0],
    packageName: "neutral-provider",
    inventoryId: "neutral",
    aliases: ["neutral-alias"],
    discovery: [".neutral"],
    inventoryDiscovery: [".neutral"],
    skillRoots: [{ project: ".neutral/skills", user: ".neutral/skills" }],
  };

  it("lists only the selected inventory composition, including an explicit empty composition", async () => {
    const root = createTempProject("jue-inspect-composition-");
    tempDirs.push(root);
    const home = tempDir();
    vi.spyOn(os, "homedir").mockReturnValue(home);
    for (const [dir, name] of [[".neutral", "neutral-skill"], [".claude", "official-skill"], [".grok", "legacy-skill"]]) {
      const skill = path.join(root, dir, "skills", name);
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "SKILL.md"), "# Test");
    }
    process.chdir(root);
    const output = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    await handler({ assets: true, adapter: "neutral-alias" } as any, { composition: [neutral] });
    expect(JSON.parse(String(output.mock.calls.at(-1)?.[0]))).toMatchObject({
      active: "neutral", project: ["neutral"], user: [], compatibility: [],
      skills: [{ name: "neutral-skill", locations: [".neutral/skills"], sameName: false }],
    });
    output.mockClear();
    await handler({ assets: true } as any, { composition: [] });
    expect(JSON.parse(String(output.mock.calls.at(-1)?.[0]))).toMatchObject({
      project: [], user: [], compatibility: [], skills: [],
    });
    expect(fs.existsSync(path.join(root, ".ai-jue"))).toBe(false);
  });

  it("preserves custom native paths while resolving a diagnostic config", async () => {
    await initI18n("en");
    const root = createTempProject("jue-inspect-composition-path-");
    tempDirs.push(root);
    vi.spyOn(os, "homedir").mockReturnValue(tempDir());
    fs.writeFileSync(path.join(root, "jue.config.js"), 'module.exports = { runtimeDir: ".neutral" };\n');
    const errors = vi.spyOn(logger, "error").mockImplementation(() => {});
    process.chdir(root);
    await handler({ extension: CLAUDE_ADAPTER, diagnostics: true } as any, { composition: [neutral] });
    expect(process.exitCode).toBe(1);
    expect(errors.mock.calls.flat().join(" ")).toContain("Runtime directory overlaps a protected path.");
    expect(fs.readdirSync(root).sort()).toEqual([".git", "jue.config.js"]);
  });
});
