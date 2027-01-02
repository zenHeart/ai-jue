import { execFileSync } from "node:child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { stripVTControlCharacters } from "node:util";
import chokidar from "chokidar";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  BUILTIN_AUTO_INSTALL_ADAPTERS,
  ensureAdaptersInstalled,
  handler,
  runAdapterList,
  type AdapterInstallRuntime,
} from "../../src/commands/apply";
import type { MergedConfig } from "../../src/config";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../../src/builtin-adapter-bootstrap";
import * as extensionLoader from "../../src/extension-loader";
import { initI18n } from "../../src/i18n";
import { logger } from "../../src/logger";
import { createTempProject } from "../helpers/temp-project";

beforeAll(async () => {
  await initI18n("en");
});

const noRealInstallRuntime: AdapterInstallRuntime = {
  spawnSync: () => {
    throw new Error("Unexpected real Adapter installation during tests");
  },
};

describe("runAdapterList per-adapter isolation", () => {
  afterEach(() => {
    // runCoreAdapter writes process.exitCode for each branch; do not leak it
    // into the rest of the test process.
    process.exitCode = 0;
    vi.restoreAllMocks();
  });

  it.each(["rules", "agents"])("refreshes generated project %s without treating them as local overrides", async section => {
    const root = createTempProject("jue-preset-refresh-");
    const prev = process.cwd();
    const home = path.join(root, "home");
    const dir = path.join(root, "node_modules/jue-preset-team");
    const input = path.join(dir, section, "verify.md");
    const output = path.join(root, ".agents", section, "verify.md");
    const run = async (options = {}) => {
      await handler({ adapter: ["antigravity"], ...options } as any, { ...noRealInstallRuntime, userHome: home });
      return process.exitCode;
    };
    try {
      fs.mkdirSync(home);
      fs.mkdirSync(path.dirname(input), { recursive: true });
      fs.writeFileSync(path.join(dir, "package.json"), '{"name":"jue-preset-team","version":"1.0.0"}');
      fs.writeFileSync(path.join(root, "jue.config.js"),
        'module.exports={presets:["team"],extensions:["ai-jue-adapter-antigravity"]}');
      fs.writeFileSync(input, "Team handoff v1");
      process.chdir(root);
      expect(await run({ "dry-run": true })).toBe(0);
      expect(fs.existsSync(output)).toBe(false);
      expect(await run()).toBe(0);
      expect(await run({ check: true })).toBe(0);
      fs.writeFileSync(input, "Team handoff v2");
      expect(await run({ check: true })).toBe(3);
      expect(fs.readFileSync(output, "utf8")).toContain("v1");
      expect(await run()).toBe(0);
      expect(fs.readFileSync(output, "utf8")).toContain("v2");
      fs.writeFileSync(output, "Local edit");
      expect(await run()).not.toBe(0);
      expect(fs.readFileSync(output, "utf8")).toBe("Local edit");
    } finally {
      process.chdir(prev);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it.each(["rules", "agents"])("keeps authored project %s editable after in-place conversion", async section => {
    const root = createTempProject("jue-authored-");
    const prev = process.cwd();
    const home = path.join(root, "home");
    const file = path.join(root, ".agents", section, "check.md");
    const run = async (options = {}) => {
      await handler({ adapter: ["antigravity"], ...options } as any, { ...noRealInstallRuntime, userHome: home });
      return process.exitCode;
    };
    try {
      process.chdir(root);
      fs.mkdirSync(home);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(path.join(root, "jue.config.js"), 'module.exports={extensions:["ai-jue-adapter-antigravity"]}');
      fs.writeFileSync(file, "Local evidence");
      expect(await run({ "dry-run": true })).toBe(0);
      expect(fs.readFileSync(file, "utf8")).toBe("Local evidence");
      expect(await run()).toBe(0);
      expect(await run({ check: true })).toBe(0);
      if (section === "rules") expect(fs.readFileSync(file, "utf8")).toContain("trigger:");
      fs.writeFileSync(file, "Updated local evidence");
      expect(await run()).toBe(0);
      const updated = fs.readFileSync(file, "utf8");
      expect(updated).toContain("Updated local evidence");
      const other = path.join(root, "other");
      fs.mkdirSync(other);
      fs.writeFileSync(path.join(other, "jue.config.js"), "module.exports=" + JSON.stringify({
        extensions: ["ai-jue-adapter-antigravity"], [section]: { check: { content: "Other source" } },
      }));
      expect(await run({ config: other })).toBe(1);
      expect(fs.readFileSync(file, "utf8")).toBe(updated);
    } finally {
      process.chdir(prev);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("blocks a real Adapter's unsupported capability before writing", async () => {
    const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-unsupported-"));
    vi.spyOn(logger, "error").mockImplementation(() => {});
    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-hermes"],
        { rules: { style: { content: "Unsupported rule body" } } } as unknown as MergedConfig,
        outputDir,
        {},
        noRealInstallRuntime,
      );
      expect(exitCode).toBe(2);
      expect(fs.readdirSync(outputDir)).toEqual([]);
    } finally {
      fs.rmSync(outputDir, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it.each([
    { label: "apply", options: {}, adapters: ["ai-jue-adapter-claude", "ai-jue-adapter-hermes"] },
    { label: "dry-run", options: { dryRun: true }, adapters: ["ai-jue-adapter-claude", "ai-jue-adapter-hermes"] },
    { label: "check", options: { check: true }, adapters: ["ai-jue-adapter-claude", "ai-jue-adapter-hermes"] },
    { label: "reverse apply", options: {}, adapters: ["ai-jue-adapter-hermes", "ai-jue-adapter-claude"] },
    { label: "reverse dry-run", options: { dryRun: true }, adapters: ["ai-jue-adapter-hermes", "ai-jue-adapter-claude"] },
    { label: "reverse check", options: { check: true }, adapters: ["ai-jue-adapter-hermes", "ai-jue-adapter-claude"] },
  ])("keeps unsupported exit code 2 across multiple targets in $label mode", async ({ options, adapters }) => {
    const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-multi-unsupported-"));
    vi.spyOn(logger, "error").mockImplementation(() => {});
    try {
      const exitCode = await runAdapterList(
        adapters,
        { rules: { style: { content: "Unsupported rule body" } } } as unknown as MergedConfig,
        outputDir,
        options,
        noRealInstallRuntime,
      );
      expect(exitCode).toBe(2);
      expect(process.exitCode).toBe(2);
      expect(fs.readdirSync(outputDir)).toEqual([]);
    } finally {
      fs.rmSync(outputDir, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it.each(["antigravity", "openclaw"])("blocks incompatible Codex and %s instructions before any write", async other => {
    const root = createTempProject("jue-shared-instructions-");
    const home = path.join(root, "home");
    const file = path.join(root, "AGENTS.md");
    const original = "Keep these project notes.\n";
    const previous = process.cwd();
    const errors = vi.spyOn(logger, "error").mockImplementation(() => {});
    const run = async (adapter: string[], options = {}) => {
      await handler({ adapter, ...options } as any, { ...noRealInstallRuntime, userHome: home });
      return process.exitCode;
    };
    try {
      fs.mkdirSync(home);
      fs.writeFileSync(file, original);
      fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports=" + JSON.stringify({
        extensions: ["codex", other].map(name => "ai-jue-adapter-" + name),
        context: { global: "Shared instructions." }, rules: { evidence: { content: "Report the result." } },
      }));
      process.chdir(root);
      for (const options of [{ "dry-run": true }, { check: true }, { "dry-run": true, check: true }, {}]) {
        errors.mockClear();
        expect(await run(["codex", other], options)).toBe(1);
        const message = errors.mock.calls.flat().join(" ");
        for (const marker of ["codex", other, "AGENTS.md"]) expect(message).toContain(marker);
        expect(fs.readFileSync(file, "utf8")).toBe(original);
        expect(fs.existsSync(path.join(root, ".agents"))).toBe(false);
        expect(fs.existsSync(path.join(root, ".ai-jue"))).toBe(false);
        expect(fs.readdirSync(home)).toEqual([]);
      }
      for (const order of [["codex", other], [other, "codex"]]) {
        expect(await run([order[0]])).toBe(0);
        const before = fs.readFileSync(file, "utf8");
        expect(before).toContain(original.trim());
        expect(before.includes("Report the result.")).toBe(order[0] === "codex");
        for (const options of [{ check: true }, { "dry-run": true }, {}, {}]) {
          expect(await run(order, options)).toBe(1);
          expect(fs.readFileSync(file, "utf8")).toBe(before);
        }
      }
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it.each(["", "Original notes.\n", "<!-- AI-JUE:START -->\nTeam notes.\n<!-- AI-JUE:END -->\n"])(
    "protects the direct source from folded rules with initial instructions %j", async original => {
      const root = createTempProject("jue-direct-instructions-");
      const previous = process.cwd();
      const home = path.join(root, "home");
      const file = path.join(root, "AGENTS.md");
      const errors = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      try {
        fs.mkdirSync(home);
        if (original) fs.writeFileSync(file, original);
        fs.mkdirSync(path.join(root, ".agents/rules"), { recursive: true });
        fs.writeFileSync(path.join(root, ".agents/rules/evidence.md"),
          "---\ntrigger: always_on\n---\n\nReport the result.\n");
        fs.writeFileSync(path.join(root, "jue.config.js"), 'module.exports={extensions:["ai-jue-adapter-antigravity","ai-jue-adapter-claude","ai-jue-adapter-codex"]}');
        process.chdir(root);
        for (const options of [{ "dry-run": true }, { check: true }, {}, {}]) {
          errors.mockClear();
          await handler({ from: "antigravity", adapter: ["claude", "codex"], ...options } as any,
            { ...noRealInstallRuntime, userHome: home });
          expect(process.exitCode).toBe(1);
          const message = errors.mock.calls.map(([text]) => String(text)).join(" ");
          for (const marker of ["antigravity", "codex", "AGENTS.md"]) expect(message).toContain(marker);
          expect(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null).toBe(original || null);
          for (const item of [".claude", "CLAUDE.md", ".ai-jue"]) expect(fs.existsSync(path.join(root, item))).toBe(false);
          expect(fs.readdirSync(home)).toEqual([]);
        }
      } finally {
        process.chdir(previous);
        fs.rmSync(root, { recursive: true, force: true });
      }
    },
  );

  it("shares native instructions in place while delivering them to a separate file", async () => {
    const root = createTempProject("jue-direct-share-");
    const previous = process.cwd();
    const home = path.join(root, "home");
    const original = "Keep the source.\r\n";
    try {
      fs.mkdirSync(home);
      fs.writeFileSync(path.join(root, "AGENTS.md"), original);
      fs.writeFileSync(path.join(root, "jue.config.js"), 'module.exports={extensions:["ai-jue-adapter-openclaw","ai-jue-adapter-claude","ai-jue-adapter-codex"]}');
      process.chdir(root);
      for (const options of [{ "dry-run": true }, {}, { check: true }, {}]) {
        await handler({ from: "openclaw", adapter: ["codex", "claude"], ...options } as any,
          { ...noRealInstallRuntime, userHome: home });
        expect(process.exitCode).toBe(0);
        expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toBe(original);
      }
      expect(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8")).toContain(original.trim());
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("resolves selected skills through host composition without installing or writing in preview", async () => {
    const root = createTempProject("jue-selected-skill-composition-");
    const previous = process.cwd();
    const home = path.join(root, "home");
    const skill = path.join(root, ".agents", "skills", "review", "SKILL.md");
    const original = "---\nname: review\ndescription: Review fixture\n---\nReview marker.\n";
    const neutral = "neutral-adapter";
    const composition = BUILTIN_ADAPTER_BOOTSTRAP
      .filter(entry => entry.inventoryId === "claude")
      .map(entry => ({ ...entry, packageName: neutral }));
    expect(composition).toHaveLength(1);
    const canResolve = vi.fn(() => false);
    const spawnSync = vi.fn(() => { throw new Error("Unexpected install in preview"); });
    const runtime = { userHome: home, canResolve, spawnSync, composition };
    const args = { adapter: ["claude"], skill: ["review"], "dry-run": true } as any;
    try {
      fs.mkdirSync(home);
      fs.mkdirSync(path.dirname(skill), { recursive: true });
      fs.writeFileSync(skill, original);
      fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};");
      process.chdir(root);
      await handler(args, runtime);
      expect(canResolve).toHaveBeenCalledWith(neutral);
      expect(canResolve).not.toHaveBeenCalledWith("ai-jue-adapter-claude");
      canResolve.mockClear();
      process.exitCode = 0;
      await handler(args, { ...runtime, composition: [] });
      expect(canResolve).toHaveBeenCalledWith("claude");
      expect(canResolve).not.toHaveBeenCalledWith("ai-jue-adapter-claude");
      expect(spawnSync).not.toHaveBeenCalled();
      expect(fs.readFileSync(skill, "utf8")).toBe(original);
      expect(fs.existsSync(path.join(root, ".claude"))).toBe(false);
      expect(fs.existsSync(path.join(root, ".ai-jue"))).toBe(false);
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("uses the host composition for implicit reverse source and registry selection", async () => {
    const root = createTempProject("jue-direct-composition-");
    const previous = process.cwd();
    const home = path.join(root, "home");
    const original = "Keep the source.\n";
    const composition = BUILTIN_ADAPTER_BOOTSTRAP
      .filter(entry => ["openclaw", "claude"].includes(entry.inventoryId))
      .map(entry => entry.inventoryId === "openclaw"
        ? { ...entry, inventoryId: "neutral-source" } : entry);
    const registry = vi.spyOn(extensionLoader, "loadCapabilityRegistry");
    try {
      fs.mkdirSync(home);
      fs.writeFileSync(path.join(root, "AGENTS.md"), original);
      fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports={};");
      process.chdir(root);
      const runtime = { ...noRealInstallRuntime, userHome: home, composition };
      await handler({ from: "neutral-source", adapter: ["ai-jue-adapter-claude"] } as any, runtime);
      expect(process.exitCode).toBe(0);
      expect(registry.mock.calls[0]?.[0]).toEqual(composition.map(entry => entry.packageName));
      expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toBe(original);
      expect(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8")).toContain(original.trim());
    } finally {
      registry.mockRestore();
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("writes identical shared instructions once and keeps the batch stable", async () => {
    const root = createTempProject("jue-shared-same-");
    const adapters = ["ai-jue-adapter-codex", "ai-jue-adapter-antigravity"];
    const config = { context: { global: "Common requirement." } } as MergedConfig;
    const run = (options = {}) => runAdapterList(adapters, config, root, options, noRealInstallRuntime);
    try {
      expect(await run({ dryRun: true })).toBe(0);
      expect(await run({ check: true })).toBe(3);
      expect(await run()).toBe(0);
      expect(await run({ check: true })).toBe(0);
      expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8").match(/Common requirement/g)).toHaveLength(1);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("allows degraded capabilities alongside supported output", async () => {
    const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-degraded-mixed-"));
    const warnings: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });
    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-hermes"],
        {
          commands: { review: { prompt: "Degraded command" } },
          skills: { demo: { content: "Supported skill" } },
        } as unknown as MergedConfig,
        outputDir,
        {},
        noRealInstallRuntime,
      );
      expect(exitCode).toBe(0);
      expect(warnings.join("\n")).toContain("capability=commands");
      expect(warnings.join("\n")).toContain("level=degraded");
      expect(fs.existsSync(path.join(outputDir, "skills", "general", "demo", "SKILL.md"))).toBe(true);
    } finally {
      fs.rmSync(outputDir, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("does not commit other targets when one Adapter fails during preparation", async () => {
    const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-batch-"));
    try {
      // Codex user scope rejects Plugin Artifacts. The batch must fail before
      // Hermes writes its workspace Artifact.
      const config = {
        targets: { codex: { scope: "user", artifact: "plugin" } },
        context: { global: "Neutral context." },
      } as unknown as MergedConfig;
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-codex", "ai-jue-adapter-hermes"],
        config,
        outputDir,
        {},
        noRealInstallRuntime,
      );
      expect(exitCode).toBe(2);
      expect(fs.readdirSync(outputDir)).toEqual([]);
    } finally {
      fs.rmSync(outputDir, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("does not partially commit when one of multiple selected Adapters is unavailable", async () => {
    const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-partial-batch-"));
    const spawnMock = vi.fn(() => ({ status: 1 }) as any);
    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
        {} as MergedConfig,
        outputDir,
        {},
        {
          canResolve: (name) => name === "ai-jue-adapter-claude",
          spawnSync: spawnMock as any,
        },
      );

      expect(exitCode).toBe(1);
      expect(fs.readdirSync(outputDir)).toEqual([]);
    } finally {
      fs.rmSync(outputDir, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("logs confirmation exceptions during a transactional batch", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-confirm-error-"));
    const outputDir = path.join(root, "output");
    fs.mkdirSync(outputDir);
    const capabilities = {
      rules: "supported",
      commands: "supported",
      skills: "supported",
      agents: "supported",
      hooks: "supported",
      mcp: "supported",
    };
    for (const [name, confirmBody] of [
      ["ai-jue-adapter-confirm-throw", "throw 'confirm string boom'"],
      ["ai-jue-adapter-confirm-ok", "return { target: 'ai-jue-adapter-confirm-ok', status: 'unconfirmed' }"],
    ] as const) {
      const packageDir = path.join(root, "node_modules", name);
      fs.mkdirSync(packageDir, { recursive: true });
      fs.writeFileSync(
        path.join(packageDir, "package.json"),
        JSON.stringify({
          name,
          version: "1.0.0",
          main: "index.js",
          peerDependencies: { "ai-jue-core": "^3.0.0" },
        }),
      );
      fs.writeFileSync(
        path.join(packageDir, "index.js"),
        `module.exports.default = { adapters: [{ id: ${JSON.stringify(name)}, capabilities: ${JSON.stringify(capabilities)}, read: async () => ({}), write: async () => [], confirm: async () => { ${confirmBody} } }] };\n`,
      );
    }
    const originalCwd = process.cwd();
    const errors: string[] = [];
    vi.spyOn(logger, "error").mockImplementation((message) => {
      errors.push(stripVTControlCharacters(String(message)));
    });
    process.chdir(root);
    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-confirm-throw", "ai-jue-adapter-confirm-ok"],
        {} as MergedConfig,
        outputDir,
        {},
        noRealInstallRuntime,
      );

      expect(exitCode).toBe(1);
      expect(process.exitCode).toBe(1);
      expect(errors.join("\n")).toContain("confirm string boom");
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("does not install a missing Adapter during dry-run", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-read-only-install-"));
    const marker = path.join(root, "installer-called");
    const executable = path.join(root, process.platform === "win32" ? "npm.cmd" : "npm");
    fs.writeFileSync(
      executable,
      process.platform === "win32"
        ? `@echo called>"${marker}"\r\n@exit /b 1\r\n`
        : `#!/bin/sh\nprintf called > "${marker}"\nexit 1\n`,
    );
    if (process.platform !== "win32") fs.chmodSync(executable, 0o755);
    const originalPath = process.env.PATH;
    process.env.PATH = `${root}${path.delimiter}${originalPath ?? ""}`;
    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-read-only-missing"],
        {} as MergedConfig,
        process.cwd(),
        { dryRun: true },
        noRealInstallRuntime,
      );

      expect(exitCode).toBe(1);
      expect(fs.existsSync(marker)).toBe(false);
    } finally {
      if (originalPath === undefined) delete process.env.PATH;
      else process.env.PATH = originalPath;
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not discover installed Adapter packages outside the config boundary", async () => {
    const root = createTempProject("jue-trust-boundary-");
    const originalCwd = process.cwd();
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      "module.exports = {};\n",
    );
    try {
      process.chdir(root);
      await handler({ all: true, "dry-run": true } as any, noRealInstallRuntime);
      expect(process.exitCode).toBe(1);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("fails closed before Adapter preparation even when watch is requested", async () => {
    const root = createTempProject("jue-apply-invalid-config-");
    const secret = "fake-secret-value-test-fixture";
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = () => { throw new Error(${JSON.stringify(secret)}); };\n`,
    );
    const originalCwd = process.cwd();
    const errors: string[] = [];
    const spawnMock = vi.fn(() => ({ status: 0 }) as any);
    vi.spyOn(logger, "error").mockImplementation((message) => {
      errors.push(stripVTControlCharacters(String(message)));
    });
    process.chdir(root);
    try {
      await handler({ adapter: ["claude"], watch: true } as any, { spawnSync: spawnMock as any });

      expect(process.exitCode).toBe(1);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(errors.join("\n")).not.toContain(secret);
      expect(fs.readdirSync(root).sort()).toEqual([".git", "jue.config.js"]);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  }, 2000);

  it("preserves the current exit code when watch shuts down", async () => {
    const root = createTempProject("jue-apply-watch-exit-");
    fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};\n");
    const originalCwd = process.cwd();
    const initialSigint = new Set(process.listeners("SIGINT"));
    const initialSigterm = new Set(process.listeners("SIGTERM"));
    const closeMock = vi.fn().mockResolvedValue(undefined);
    const watcher = {
      on: vi.fn().mockReturnThis(),
      close: closeMock,
    } as any;
    const watchSpy = vi.spyOn(chokidar, "watch").mockReturnValue(watcher);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(((code) => {
      return undefined as never;
    }) as any);
    process.chdir(root);
    try {
      void handler({ adapter: ["claude"], watch: true } as any, noRealInstallRuntime).catch(() => {});
      await vi.waitFor(() => expect(watchSpy).toHaveBeenCalledTimes(1));

      process.exitCode = 7;
      const cleanup = process.listeners("SIGTERM").find(
        (listener) => !initialSigterm.has(listener),
      );
      expect(cleanup).toBeTypeOf("function");
      await (cleanup as () => Promise<void>)();

      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(exitSpy).toHaveBeenCalledWith(7);
    } finally {
      for (const [signal, initial] of [
        ["SIGINT", initialSigint],
        ["SIGTERM", initialSigterm],
      ] as const) {
        for (const listener of process.listeners(signal)) {
          if (!initial.has(listener)) process.removeListener(signal, listener);
        }
      }
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  }, 5000);

  it("rejects an incompatible project-local Adapter before importing it", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-incompatible-adapter-"));
    const packageRoot = path.join(root, "node_modules", "ai-jue-adapter-stale");
    const outputDir = path.join(root, "output");
    const marker = path.join(root, "imported");
    const originalCwd = process.cwd();
    fs.mkdirSync(packageRoot, { recursive: true });
    fs.mkdirSync(outputDir);
    fs.writeFileSync(
      path.join(packageRoot, "package.json"),
      JSON.stringify({
        name: "ai-jue-adapter-stale",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^1.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(packageRoot, "index.js"),
      `require("fs").writeFileSync(${JSON.stringify(marker)}, "imported");`,
    );

    try {
      process.chdir(root);
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-stale"],
        {} as MergedConfig,
        outputDir,
        { dryRun: true },
        noRealInstallRuntime,
      );

      expect(exitCode).toBe(2);
      expect(fs.existsSync(marker)).toBe(false);
      expect(fs.readdirSync(outputDir)).toEqual([]);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it.each(["dry-run", "check"] as const)(
    "keeps the config project and isolated user root unchanged during --%s",
    async (mode) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-${mode}-zero-write-`));
      const projectRoot = createTempProject("project-", root);
      const userHome = path.join(root, "home");
      const skillRoot = path.join(projectRoot, "vendor", "neutral-skill");
      fs.mkdirSync(skillRoot, { recursive: true });
      fs.mkdirSync(userHome, { recursive: true });
      fs.writeFileSync(
        path.join(skillRoot, "SKILL.md"),
        "---\ndescription: Neutral\n---\nNeutral skill\n",
      );
      fs.writeFileSync(
        path.join(projectRoot, "jue.config.js"),
        'module.exports={targets:{claude:{scope:"user"}},capabilities:{neutral:{source:"file:./vendor/neutral-skill",type:"skill"}}};\n',
      );
      const lockPath = path.join(projectRoot, "ai-jue.lock");
      fs.writeFileSync(lockPath, '{"version":1,"capabilities":{}}\n');
      const snapshot = (directory: string): Array<[string, string]> => {
        const files: Array<[string, string]> = [];
        const visit = (current: string) => {
          for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            const absolute = path.join(current, entry.name);
            if (entry.isDirectory()) visit(absolute);
            else files.push([path.relative(directory, absolute), fs.readFileSync(absolute, "base64")]);
          }
        };
        visit(directory);
        return files.sort(([left], [right]) => left.localeCompare(right));
      };
      const beforeProject = snapshot(projectRoot);
      const beforeHome = snapshot(userHome);
      const logLines: string[] = [];
      vi.spyOn(logger, "info").mockImplementation((message) => {
        logLines.push(stripVTControlCharacters(String(message)));
      });
      const originalCwd = process.cwd();
      process.chdir(projectRoot);
      try {
        await handler(
          {
            adapter: ["claude"],
            scope: "user",
            [mode]: true,
          } as any,
          { userHome, ...noRealInstallRuntime },
        );

        expect(snapshot(projectRoot)).toEqual(beforeProject);
        expect(snapshot(userHome)).toEqual(beforeHome);
        expect(logLines).toContain(
          `adapter=claude-code scope=user root=${userHome} artifact=project`,
        );
      } finally {
        process.chdir(originalCwd);
        fs.rmSync(root, { recursive: true, force: true });
        process.exitCode = 0;
      }
    },
  );

  it("blocks apply --frozen with a non-zero exit code when capability content drifts from Git", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-apply-frozen-drift-"));
    const projectRoot = path.join(root, "project");
    const userHome = path.join(root, "home");
    const skillRoot = path.join(projectRoot, "vendor", "neutral-skill");
    fs.mkdirSync(skillRoot, { recursive: true });
    fs.mkdirSync(userHome, { recursive: true });
    fs.writeFileSync(
      path.join(skillRoot, "SKILL.md"),
      "---\ndescription: Neutral\n---\nTrusted skill body\n",
    );
    fs.writeFileSync(
      path.join(projectRoot, "jue.config.js"),
      'module.exports={extensions:["ai-jue-adapter-claude"],capabilities:{neutral:{source:"file:./vendor/neutral-skill",type:"skill"}}};\n',
    );
    const originalCwd = process.cwd();
    process.chdir(projectRoot);
    try {
      const git = (...args: string[]) => execFileSync("git", ["-c", "core.hooksPath=" + os.devNull, ...args]);
      git("init", "-q");
      const name = "ai-jue-adapter-claude";
      const manifest = { name, version: "3.0.0", main: "index.js", peerDependencies: { "ai-jue-core": "^3.0.0" } };
      const rootPackage = { dependencies: { [name]: "file:vendor/adapter" } };
      const dir = path.join(projectRoot, "vendor/adapter");
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
      fs.writeFileSync(path.join(dir, "index.js"), "module.exports = require(" + JSON.stringify(require.resolve(name)) + ");");
      fs.writeFileSync("package.json", JSON.stringify(rootPackage));
      fs.writeFileSync("package-lock.json", JSON.stringify({lockfileVersion: 3, packages: {
        "": rootPackage, "vendor/adapter": manifest,
        ["node_modules/" + name]: {link: true, resolved: "vendor/adapter"},
      }}));
      git("add", ".");
      fs.mkdirSync("node_modules");
      fs.symlinkSync(dir, path.join("node_modules", name), "junction");
      git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "initial");
      fs.writeFileSync(path.join(projectRoot, "ai-jue.lock"), "untouched");
      await handler({ adapter: ["claude"] } as any, { userHome, ...noRealInstallRuntime });
      expect(process.exitCode ?? 0).toBe(0);
      const lockPath = path.join(projectRoot, "ai-jue.lock");
      const lockBefore = fs.readFileSync(lockPath, "utf8");

      // Matching frozen apply exits 0 and keeps ai-jue.lock unchanged.
      process.exitCode = 0;
      await handler({ adapter: ["claude"], frozen: true } as any, { userHome, ...noRealInstallRuntime });
      expect(process.exitCode).toBe(0);
      expect(fs.readFileSync(lockPath, "utf8")).toBe(lockBefore);

      // Tamper with source content; frozen apply must fail non-zero and not apply tampered content.
      fs.writeFileSync(
        path.join(skillRoot, "SKILL.md"),
        "---\ndescription: Neutral\n---\nTampered skill body\n",
      );
      vi.spyOn(logger, "error").mockImplementation(() => {});
      process.exitCode = 0;
      await handler({ adapter: ["claude"], frozen: true } as any, { userHome, ...noRealInstallRuntime });
      expect(process.exitCode).toBe(1);
      expect(fs.readFileSync(lockPath, "utf8")).toBe(lockBefore);
      const appliedSkill = fs.readFileSync(
        path.join(projectRoot, ".claude", "skills", "neutral", "SKILL.md"),
        "utf8",
      );
      expect(appliedSkill).toContain("Trusted skill body");
      expect(appliedSkill).not.toContain("Tampered skill body");
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });
});

describe("H3 auto-install allowlist and extensions trust gating", () => {
  afterEach(() => {
    process.exitCode = 0;
    vi.restoreAllMocks();
  });

  it("auto-installs allowlisted built-in Adapters with --ignore-scripts", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-allow-"));
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      let installed = false;
      const spawnMock = vi.fn(() => {
        installed = true;
        return { status: 0 } as any;
      });

      expect(BUILTIN_AUTO_INSTALL_ADAPTERS.has("ai-jue-adapter-codex")).toBe(true);
      const ready = await ensureAdaptersInstalled(
        ["ai-jue-adapter-codex"],
        true,
        {
          spawnSync: spawnMock as any,
          canResolve: () => installed,
        },
      );

      expect(ready).toEqual(["ai-jue-adapter-codex"]);
      expect(spawnMock).toHaveBeenCalledTimes(1);
      expect(spawnMock).toHaveBeenCalledWith(
        "npm",
        ["install", "-D", "--ignore-scripts", "ai-jue-adapter-codex"],
        expect.objectContaining({ cwd: fs.realpathSync(root) }),
      );
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("uses only the host installation policy, independently of maintainer identity", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-policy-"));
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      const neutral = "ai-jue-adapter-neutral";
      const official = "ai-jue-adapter-codex";
      let installed = false;
      const spawnMock = vi.fn(() => {
        installed = true;
        return { status: 0 } as any;
      });
      const runtime = {
        autoInstallPackages: new Set([neutral]),
        spawnSync: spawnMock as any,
        canResolve: (name: string) => name === neutral && installed,
      };
      expect(await ensureAdaptersInstalled([neutral, official], false, runtime)).toEqual([]);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(await ensureAdaptersInstalled([neutral, official], true, runtime)).toEqual([neutral]);
      expect(spawnMock).toHaveBeenCalledTimes(1);
      expect(spawnMock).toHaveBeenCalledWith(
        "npm", ["install", "-D", "--ignore-scripts", neutral], expect.any(Object),
      );
      spawnMock.mockClear();
      expect(await ensureAdaptersInstalled([official], true, {
        ...runtime, autoInstallPackages: new Set<string>(),
      })).toEqual([]);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(await runAdapterList([neutral], { extensions: [official] }, root, {}, runtime)).toBe(1);
      expect(spawnMock).not.toHaveBeenCalled();
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("discovers missing Adapters from the selected host composition, including an empty one", async () => {
    const root = createTempProject("jue-apply-composition-");
    const previous = process.cwd();
    const home = path.join(root, "home");
    const neutral = "ai-jue-adapter-neutral";
    const official = "ai-jue-adapter-claude";
    const spawnMock = vi.fn(() => ({ status: 1 }) as any);
    const runtime = {
      userHome: home,
      autoInstallPackages: new Set([neutral, official]),
      spawnSync: spawnMock,
      canResolve: () => false,
      composition: [{
        packageName: neutral, autoInstall: false, inventoryId: "neutral",
        aliases: [], discovery: [".neutral"], inventoryDiscovery: [".neutral"], skillRoots: [],
      }],
    };
    try {
      fs.mkdirSync(home);
      fs.mkdirSync(path.join(root, ".claude"));
      fs.mkdirSync(path.join(root, ".neutral"));
      fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};");
      process.chdir(root);
      await handler({ all: true } as any, runtime);
      expect(spawnMock).toHaveBeenCalledTimes(1);
      expect(spawnMock).toHaveBeenCalledWith(
        "npm", ["install", "-D", "--ignore-scripts", neutral], expect.any(Object),
      );
      spawnMock.mockClear();
      await handler({ adapter: ["neutral"] } as any, runtime);
      expect(spawnMock).toHaveBeenCalledTimes(1);
      expect(spawnMock).toHaveBeenCalledWith(
        "npm", ["install", "-D", "--ignore-scripts", neutral], expect.any(Object),
      );
      spawnMock.mockClear();
      vi.stubEnv("CLAUDECODE", "1");
      vi.stubEnv("CODEX_THREAD_ID", "");
      vi.stubEnv("CODEX_CI", "");
      try {
        await handler({} as any, runtime);
        expect(spawnMock).toHaveBeenCalledTimes(1);
        expect(spawnMock).toHaveBeenCalledWith(
          "npm", ["install", "-D", "--ignore-scripts", neutral], expect.any(Object),
        );
      } finally {
        vi.unstubAllEnvs();
      }
      spawnMock.mockClear();
      await handler({ adapter: ["neutral"] } as any, { ...runtime, composition: [] });
      expect(spawnMock).not.toHaveBeenCalled();
      await handler({ all: true } as any, { ...runtime, composition: [] });
      expect(spawnMock).not.toHaveBeenCalled();
      const configuredRoot = createTempProject("configured-", root);
      fs.writeFileSync(path.join(configuredRoot, "jue.config.js"), "module.exports = { targets: { neutral: {} } };");
      process.chdir(configuredRoot);
      await handler({} as any, runtime);
      expect(spawnMock).toHaveBeenCalledTimes(1);
      expect(spawnMock).toHaveBeenCalledWith(
        "npm", ["install", "-D", "--ignore-scripts", neutral], expect.any(Object),
      );
      spawnMock.mockClear();
      await handler({} as any, { ...runtime, composition: [] });
      expect(spawnMock).not.toHaveBeenCalled();
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("blocks real auto-install when the test guard is active", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-guard-"));
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-guard-bin-"));
    const marker = path.join(binDir, "installer-called");
    const executable = path.join(binDir, process.platform === "win32" ? "npm.cmd" : "npm");
    fs.writeFileSync(
      executable,
      process.platform === "win32"
        ? `@echo called>"${marker}"\r\n@exit /b 0\r\n`
        : `#!/bin/sh\nprintf called > "${marker}"\nexit 0\n`,
    );
    if (process.platform !== "win32") fs.chmodSync(executable, 0o755);

    const originalCwd = process.cwd();
    const originalPath = process.env.PATH;
    const originalGuard = process.env.AI_JUE_DISABLE_AUTO_INSTALL;
    process.env.AI_JUE_DISABLE_AUTO_INSTALL = "1";
    process.env.PATH = `${binDir}${path.delimiter}${originalPath ?? ""}`;
    process.chdir(root);
    vi.spyOn(logger, "warn").mockImplementation(() => {});
    try {
      const ready = await ensureAdaptersInstalled(
        ["ai-jue-adapter-codex"],
        true,
        { canResolve: () => false },
      );

      expect(ready).toEqual([]);
      expect(fs.existsSync(marker)).toBe(false);
      expect(fs.readdirSync(root)).toEqual([]);
    } finally {
      process.chdir(originalCwd);
      if (originalPath === undefined) delete process.env.PATH;
      else process.env.PATH = originalPath;
      if (originalGuard === undefined) delete process.env.AI_JUE_DISABLE_AUTO_INSTALL;
      else process.env.AI_JUE_DISABLE_AUTO_INSTALL = originalGuard;
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(binDir, { recursive: true, force: true });
    }
  });

  it("uses pnpm --ignore-scripts when pnpm-lock.yaml is present", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-pnpm-"));
    fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      let installed = false;
      const spawnMock = vi.fn(() => {
        installed = true;
        return { status: 0 } as any;
      });

      const ready = await ensureAdaptersInstalled(
        ["ai-jue-adapter-claude"],
        true,
        {
          spawnSync: spawnMock as any,
          canResolve: () => installed,
        },
      );

      expect(ready).toEqual(["ai-jue-adapter-claude"]);
      expect(spawnMock).toHaveBeenCalledWith(
        "pnpm",
        ["add", "-D", "--ignore-scripts", "ai-jue-adapter-claude"],
        expect.any(Object),
      );
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses auto-install for packages outside the built-in allowlist and prints manual install hint", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-autoinstall-block-"));
    const originalCwd = process.cwd();
    process.chdir(root);
    const warnings: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });
    const spawnMock = vi.fn(() => ({ status: 0 }) as any);

    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-evil-thirdparty"],
        {} as MergedConfig,
        root,
        {},
        {
          spawnSync: spawnMock as any,
          canResolve: () => false,
        },
      );

      expect(exitCode).toBe(1);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(
        warnings.some(
          (line) =>
            line.includes("ai-jue-adapter-evil-thirdparty") &&
            line.includes("npm install -D --ignore-scripts ai-jue-adapter-evil-thirdparty"),
        ),
      ).toBe(true);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not load installed unlisted Adapters when config.extensions is declared", async () => {
    const root = createTempProject("jue-extensions-allowlist-");
    const unlistedPkg = path.join(root, "node_modules", "ai-jue-adapter-unlisted");
    const marker = path.join(root, "unlisted-loaded.marker");
    fs.mkdirSync(unlistedPkg, { recursive: true });
    fs.writeFileSync(
      path.join(unlistedPkg, "package.json"),
      JSON.stringify({
        name: "ai-jue-adapter-unlisted",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(unlistedPkg, "index.js"),
      `require("fs").writeFileSync(${JSON.stringify(marker)}, "LOADED");\n` +
        `module.exports.default = { adapters: [{ id: "unlisted", capabilities: { rules: "supported", commands: "supported", skills: "supported", agents: "supported", hooks: "supported", mcp: "supported" }, read: async () => ({}), write: async () => [], confirm: async () => ({ target: "unlisted", status: "unconfirmed" }) }] };\n`,
    );
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = { extensions: ["ai-jue-adapter-codex"], context: { global: "Trusted only" } };\n`,
    );

    const warnings: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ all: true } as any, noRealInstallRuntime);

      expect(process.exitCode).toBe(0);
      expect(fs.existsSync(marker)).toBe(false);
      // Listed adapter (codex) wrote AGENTS.md, while unlisted adapters (e.g. claude / unlisted) were skipped.
      expect(fs.existsSync(path.join(root, "AGENTS.md"))).toBe(true);
      expect(fs.existsSync(path.join(root, "CLAUDE.md"))).toBe(false);
      expect(
        warnings.some(
          (line) =>
            line.includes("ai-jue-adapter-unlisted") &&
            line.includes("extensions"),
        ),
      ).toBe(true);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(root, { recursive: true, force: true });
      process.exitCode = 0;
    }
  });

  it("blocks explicitly requested adapters not listed in config.extensions", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-extensions-explicit-block-"));
    const warnings: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });
    const spawnMock = vi.fn(() => ({ status: 0 }) as any);

    try {
      const exitCode = await runAdapterList(
        ["ai-jue-adapter-claude"],
        { extensions: ["ai-jue-adapter-codex"] } as MergedConfig,
        root,
        {},
        { spawnSync: spawnMock as any },
      );

      expect(exitCode).toBe(1);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(fs.readdirSync(root)).toEqual([]);
      expect(
        warnings.some((line) => line.includes("ai-jue-adapter-claude")),
      ).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
