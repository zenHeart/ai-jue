import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigSchema, loadConfig } from "../src/config";
import { renderConfigTemplate } from "../src/commands/init";
import { loadAssetsFromDir } from "../src/preset";
import { resolveFinalConfig } from "../src/resolver";

const CLI_DIST = path.resolve(__dirname, "..", "dist", "cli.js");
const PKG_VERSION: string = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "..", "package.json"), "utf8"),
).version;

function ensureBuiltCli(): void {
  if (!fs.existsSync(CLI_DIST)) {
    throw new Error(`Expected built CLI at ${CLI_DIST}; run npm run build first.`);
  }
}

function runBuiltCli(args: string[], cwd: string) {
  ensureBuiltCli();
  return spawnSync(process.execPath, [CLI_DIST, ...args], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      AI_JUE_LANG: "en",
    },
  });
}

describe("CLI H6 hardening: banner, strict parsing, init templates, default language, create-preset validation", () => {
  const originalCwd = process.cwd();
  const tempDirs: string[] = [];

  function makeTempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    process.chdir(originalCwd);
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("1. i18next support banner elimination", () => {
    it("prints only the CLI version on --version with no Locize/i18next banner", () => {
      const dir = makeTempDir("jue-h6-version-");
      const res = runBuiltCli(["--version"], dir);

      expect(res.status).toBe(0);
      expect(res.stdout).not.toMatch(/locize|i18next/i);
      expect(res.stdout.trim()).toBe(PKG_VERSION);
    });

    it("emits pure parseable JSON on stdout for `jue check --json` without banner pollution", () => {
      const dir = makeTempDir("jue-h6-check-json-");
      fs.writeFileSync(
        path.join(dir, "ai.config.js"),
        'module.exports = { context: { global: "No presets" } };\n',
      );

      const res = runBuiltCli(["check", "--json"], dir);

      expect(res.status).toBe(0);
      expect(res.stdout).not.toMatch(/locize|i18next/i);
      expect(() => JSON.parse(res.stdout)).not.toThrow();
      expect(JSON.parse(res.stdout)).toEqual({ presets: [] });
    });
  });

  describe("2. yargs strict mode across top-level and nested subcommands", () => {
    it.each([
      ["unknown option on apply", ["apply", "--target", "codex"]],
      ["unknown top-level command", ["preset", "create", "demo"]],
      ["unknown option on init", ["init", "--unknown-flag"]],
      ["extra positional on init", ["init", "unexpected"]],
      ["unknown option on check", ["check", "--json", "--bogus"]],
      ["unknown option on inspect", ["inspect", "--target", "codex"]],
      ["unknown subcommand on capability", ["capability", "bogus"]],
      ["unknown option on capability update", ["capability", "update", "--bogus"]],
      ["unknown subcommand on extension", ["extension", "bogus"]],
      ["unknown option on extension validate", ["extension", "validate", "./pkg", "--bogus"]],
    ] as const)("exits non-zero for %s (%j)", (_label, args) => {
      const dir = makeTempDir("jue-h6-strict-");
      const res = runBuiltCli([...args], dir);

      expect(res.status).not.toBe(0);
      expect(res.stderr).toMatch(/unknown argument/i);
    });

    it("preserves registered compatibility alias --adpater on apply", () => {
      const dir = makeTempDir("jue-h6-adpater-");
      fs.writeFileSync(
        path.join(dir, "ai.config.js"),
        'module.exports = { context: { global: "Compat test" } };\n',
      );

      const res = runBuiltCli(["apply", "--adpater", "codex", "--dry-run"], dir);

      expect(res.status).toBe(0);
      expect(res.stderr).not.toMatch(/unknown argument/i);
      expect(res.stderr).toMatch(/--adpater/i);
    });

    it("accepts --artifact-kind alias and global --lang flag under strict mode", () => {
      const dir = makeTempDir("jue-h6-valid-flags-");
      fs.writeFileSync(
        path.join(dir, "ai.config.js"),
        'module.exports = { context: { global: "Flag test" } };\n',
      );

      const res = runBuiltCli(
        ["apply", "--adapter", "codex", "--artifact-kind", "project", "--dry-run", "--lang", "en"],
        dir,
      );

      expect(res.status).toBe(0);
      expect(res.stderr).not.toMatch(/unknown argument/i);
    });
  });

  describe("3. init config template alignment (ESM & CJS, schema valid, no broken @type)", () => {
    it("generates a CJS ai.config.js template that loads cleanly and passes ConfigSchema", async () => {
      const dir = makeTempDir("jue-h6-init-cjs-");
      const content = renderConfigTemplate("base", false);

      expect(content).not.toContain("@type");
      expect(content).not.toContain("import('ai-jue')");
      expect(content).not.toMatch(/\bpreset\s*:/);
      expect(content).toContain("module.exports = {");
      expect(content).toContain('presets: ["base"]');
      expect(content).toContain('language: "en"');

      fs.writeFileSync(path.join(dir, "ai.config.js"), content);
      process.chdir(dir);

      const loaded = await loadConfig();
      const parsed = ConfigSchema.parse(loaded);
      expect(parsed.presets).toEqual(["base"]);
      expect(parsed.language).toBe("en");
      expect(parsed.mcp).toEqual({ servers: {} });
      expect(parsed.agents).toEqual({});
    });

    it("generates an ESM ai.config.js template for type=module projects that loads cleanly and passes ConfigSchema", async () => {
      const dir = makeTempDir("jue-h6-init-esm-");
      fs.writeFileSync(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "esm-demo", type: "module" }),
      );
      const content = renderConfigTemplate("my-team", true);

      expect(content).not.toContain("@type");
      expect(content).not.toContain("import('ai-jue')");
      expect(content).not.toContain("module.exports");
      expect(content).toContain("export default {");
      expect(content).toContain('presets: ["my-team"]');
      expect(content).toContain('language: "en"');

      fs.writeFileSync(path.join(dir, "ai.config.js"), content);
      process.chdir(dir);

      const loaded = await loadConfig();
      const parsed = ConfigSchema.parse(loaded);
      expect(parsed.presets).toEqual(["my-team"]);
      expect(parsed.language).toBe("en");
      expect(parsed.mcp).toEqual({ servers: {} });
      expect(parsed.agents).toEqual({});
    });

    it("falls back to base preset when given blank input", () => {
      const content = renderConfigTemplate("   ", false);
      expect(content).toContain('presets: ["base"]');
    });
  });

  describe("4. default content language alignment with reference/project-config.md (en)", () => {
    it("defaults to English content for jue-preset-base when language is omitted", async () => {
      const dir = makeTempDir("jue-h6-default-lang-");
      process.chdir(dir);

      const resolved = await resolveFinalConfig({ presets: ["base"] } as any);

      expect(resolved.context?.global).toContain("Agentic SDLC Meta-Rules (English Version)");
      expect(resolved.context?.global).not.toContain("Chinese Version");
      expect(resolved.commands?.fix?.prompt).not.toMatch(/[\u4e00-\u9fff]/);
    });

    it("still resolves Chinese content when language is explicitly set to zh", async () => {
      const dir = makeTempDir("jue-h6-zh-lang-");
      process.chdir(dir);

      const resolved = await resolveFinalConfig({ presets: ["base"], language: "zh" } as any);

      expect(resolved.context?.global).toContain("Agentic SDLC Meta-Rules (Chinese Version)");
    });

    it("defaults loadAssetsFromDir to English variants when userLanguage is omitted", async () => {
      const dir = makeTempDir("jue-h6-assets-default-lang-");
      fs.writeFileSync(path.join(dir, "AGENTS.md"), "中文上下文");
      fs.writeFileSync(path.join(dir, "AGENTS.en.md"), "English context");
      const rulesDir = path.join(dir, "rules");
      fs.mkdirSync(rulesDir, { recursive: true });
      fs.writeFileSync(path.join(rulesDir, "style.md"), "中文规则");
      fs.writeFileSync(path.join(rulesDir, "style.en.md"), "English rule");

      const defaultConfig = await loadAssetsFromDir(dir);
      expect(defaultConfig.context?.global).toBe("English context");
      expect(defaultConfig.rules?.style?.content).toBe("English rule");

      const zhConfig = await loadAssetsFromDir(dir, "zh");
      expect(zhConfig.context?.global).toBe("中文上下文");
      expect(zhConfig.rules?.style?.content).toBe("中文规则");
    });
  });

  describe("5. create-preset CLI rejects unsafe names", () => {
    it("exits non-zero and creates nothing when given a path traversal name via CLI", () => {
      const parentDir = makeTempDir("jue-h6-create-preset-");
      const workDir = path.join(parentDir, "workspace");
      fs.mkdirSync(workDir, { recursive: true });

      const res = runBuiltCli(["create-preset", "../escaped"], workDir);

      expect(res.status).toBe(1);
      expect(res.stderr).toMatch(/invalid preset name/i);
      expect(fs.readdirSync(workDir)).toEqual([]);
      expect(fs.readdirSync(parentDir)).toEqual(["workspace"]);
    });
  });
});
