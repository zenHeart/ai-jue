import fs from "fs";
import os from "os";
import path from "path";
import { stripVTControlCharacters } from "node:util";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { handler as listHandler } from "../../src/commands/list";
import {
  handler as validateHandler,
  resolvePresetPackageName,
} from "../../src/commands/validate";
import { handler as checkHandler } from "../../src/commands/check";
import { initI18n } from "../../src/i18n";
import { logger } from "../../src/logger";

beforeAll(async () => {
  await initI18n("en");
});

describe("legacy commands regression (H7)", () => {
  const originalCwd = process.cwd();
  const tempDirs: string[] = [];

  function tempDir(label: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), label));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = 0;
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("list command (read-only lock preservation)", () => {
    it("does not generate ai-jue.lock when listing a project with file capabilities", async () => {
      const root = tempDir("jue-list-no-lock-");
      const skillDir = path.join(root, "vendor", "demo-skill");
      fs.mkdirSync(skillDir, { recursive: true });
      fs.writeFileSync(
        path.join(skillDir, "SKILL.md"),
        "---\ndescription: Demo\n---\nDemo skill body\n",
      );
      fs.writeFileSync(
        path.join(root, "ai.config.cjs"),
        'module.exports = { capabilities: { demo: { source: "file:./vendor/demo-skill", type: "skill" } } };\n',
      );

      const warnings: string[] = [];
      vi.spyOn(logger, "warn").mockImplementation((msg) => {
        warnings.push(stripVTControlCharacters(String(msg)));
      });
      vi.spyOn(logger, "info").mockImplementation(() => {});
      vi.spyOn(logger, "log").mockImplementation(() => {});

      process.chdir(root);
      await listHandler({ type: "all" } as any);

      expect(fs.existsSync(path.join(root, "ai-jue.lock"))).toBe(false);
      expect(warnings.some((line) => line.toLowerCase().includes("deprecated"))).toBe(true);
    });

    it("preserves an existing ai-jue.lock byte-for-byte even when config has no capabilities", async () => {
      const root = tempDir("jue-list-keep-lock-");
      const lockPath = path.join(root, "ai-jue.lock");
      const sentinelLock = '{"version":1,"capabilities":{"preserved":{"source":"file:./x","type":"skill"}}}\n';
      fs.writeFileSync(lockPath, sentinelLock);
      fs.writeFileSync(
        path.join(root, "ai.config.cjs"),
        'module.exports = { context: { global: "No capabilities here" } };\n',
      );

      vi.spyOn(logger, "warn").mockImplementation(() => {});
      vi.spyOn(logger, "info").mockImplementation(() => {});
      vi.spyOn(logger, "log").mockImplementation(() => {});

      process.chdir(root);
      await listHandler({ type: "all" } as any);

      expect(fs.existsSync(lockPath)).toBe(true);
      expect(fs.readFileSync(lockPath, "utf8")).toBe(sentinelLock);
    });

    it("blocks remote capability fetches in read-only mode instead of fetching over network", async () => {
      const root = tempDir("jue-list-no-remote-");
      fs.writeFileSync(
        path.join(root, "ai.config.cjs"),
        'module.exports = { capabilities: { remote: { source: "github:example/nonexistent-repo", type: "skill", ref: "main" } } };\n',
      );

      vi.spyOn(logger, "warn").mockImplementation(() => {});
      process.chdir(root);

      await expect(listHandler({ type: "all" } as any)).rejects.toThrow(/read-only/i);
      expect(fs.existsSync(path.join(root, "ai-jue.lock"))).toBe(false);
    });
  });

  describe("validate command (preset prefix handling)", () => {
    it("does not duplicate the jue-preset- prefix when already present", () => {
      expect(resolvePresetPackageName("jue-preset-demo")).toBe("jue-preset-demo");
      expect(resolvePresetPackageName("demo")).toBe("jue-preset-demo");
    });

    it("resolves both prefixed and unprefixed preset names cleanly", async () => {
      const root = tempDir("jue-validate-prefix-");
      for (const pkgName of ["jue-preset-prefixed", "jue-preset-short"]) {
        const pkgDir = path.join(root, "node_modules", pkgName);
        fs.mkdirSync(pkgDir, { recursive: true });
        fs.writeFileSync(
          path.join(pkgDir, "package.json"),
          JSON.stringify({ name: pkgName, version: "1.0.0" }),
        );
      }
      fs.writeFileSync(
        path.join(root, "ai.config.cjs"),
        'module.exports = { presets: ["jue-preset-prefixed", "short"] };\n',
      );

      const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => {
        throw new Error("process.exit should not be called");
      }) as never);
      const warnings: string[] = [];
      const successes: string[] = [];
      vi.spyOn(logger, "warn").mockImplementation((msg) => {
        warnings.push(stripVTControlCharacters(String(msg)));
      });
      vi.spyOn(logger, "info").mockImplementation(() => {});
      vi.spyOn(logger, "success").mockImplementation((msg) => {
        successes.push(stripVTControlCharacters(String(msg)));
      });

      process.chdir(root);
      await validateHandler({} as any);

      expect(exitSpy).not.toHaveBeenCalled();
      expect(
        successes.some((line) => line.includes('Preset "jue-preset-prefixed" found.')),
      ).toBe(true);
      expect(
        successes.some((line) => line.includes('Preset "short" found.')),
      ).toBe(true);
      expect(warnings.some((line) => line.toLowerCase().includes("deprecated"))).toBe(true);
    });
  });

  describe("check command (deprecation without polluting --json)", () => {
    it("keeps stdout valid JSON while emitting deprecation notice on stderr", async () => {
      const root = tempDir("jue-check-json-");
      fs.writeFileSync(
        path.join(root, "ai.config.cjs"),
        "module.exports = { context: { global: 'No presets' } };\n",
      );

      const stdoutLines: string[] = [];
      const stderrWarnings: string[] = [];
      vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
        stdoutLines.push(args.map(String).join(" "));
      });
      vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
        stderrWarnings.push(stripVTControlCharacters(args.map(String).join(" ")));
      });

      process.chdir(root);
      await checkHandler({ json: true } as any);

      expect(stdoutLines).toHaveLength(1);
      expect(JSON.parse(stdoutLines[0])).toEqual({ presets: [] });
      expect(
        stderrWarnings.some((line) => line.toLowerCase().includes("deprecated")),
      ).toBe(true);
    });
  });
});
