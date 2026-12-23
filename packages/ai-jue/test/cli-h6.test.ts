import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { afterEach, describe, expect, it } from "vitest";
import { ConfigSchema, loadConfig } from "../src/config";
import { renderConfigTemplate } from "../src/commands/init";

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
      HOME: cwd, USERPROFILE: cwd,
      AI_JUE_LANG: "en",
    },
  });
}

describe("CLI H6 hardening: banner, strict parsing, init templates", () => {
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

    it("emits pure parseable JSON on stdout for `jue inspect --assets` without banner pollution", () => {
      const dir = makeTempDir("jue-h6-check-json-");
      fs.writeFileSync(
        path.join(dir, "jue.config.js"),
        'module.exports = { context: { global: "No presets" } };\n',
      );

      const res = runBuiltCli(["inspect", "--assets"], dir);

      expect(res.status).toBe(0);
      expect(res.stdout).not.toMatch(/locize|i18next/i);
      expect(() => JSON.parse(res.stdout)).not.toThrow();
      expect(JSON.parse(res.stdout)).toMatchObject({ skills: [] });
    });
  });

  describe("2. yargs strict mode across top-level and nested subcommands", () => {
    it.each([
      ["misspelled adapter", ["apply", "--adpater", "codex"]],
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

    it.each(["list", "check", "validate", "format", "capability", "extension", "create-preset"])(
      "rejects removed command %s without writing", command => {
        const dir = makeTempDir("jue-removed-");
        const res = runBuiltCli([command], dir);
        expect(res.status).not.toBe(0);
        expect(fs.readdirSync(dir)).toEqual([]);
      },
    );

    it("accepts --artifact under strict mode", () => {
      const dir = makeTempDir("jue-h6-valid-flags-");
      fs.writeFileSync(
        path.join(dir, "jue.config.js"),
        'module.exports = { context: { global: "Flag test" } };\n',
      );

      const res = runBuiltCli(
        ["apply", "--adapter", "codex", "--artifact", "project", "--dry-run"],
        dir,
      );

      expect(res.status).toBe(0);
      expect(res.stderr).not.toMatch(/unknown argument/i);
    });
  });

  describe("3. init config template alignment (ESM & CJS, schema valid, no broken @type)", () => {
    it("generates a CJS jue.config.js template that loads cleanly and passes ConfigSchema", async () => {
      const dir = makeTempDir("jue-h6-init-cjs-");
      const content = renderConfigTemplate("base", false);

      expect(content).not.toContain("@type");
      expect(content).not.toContain("import('ai-jue')");
      expect(content).not.toMatch(/\bpreset\s*:/);
      expect(content).toContain("module.exports = {");
      expect(content).toContain('presets: ["base"]');

      fs.writeFileSync(path.join(dir, "jue.config.js"), content);
      process.chdir(dir);

      const loaded = await loadConfig();
      const parsed = ConfigSchema.parse(loaded);
      expect(parsed.presets).toEqual(["base"]);
      expect(parsed.mcp).toBeUndefined();
      expect(parsed.agents).toBeUndefined();
    });

    it("generates an ESM jue.config.js template for type=module projects that loads cleanly and passes ConfigSchema", async () => {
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

      fs.writeFileSync(path.join(dir, "jue.config.js"), content);
      process.chdir(dir);

      const loaded = await loadConfig();
      const parsed = ConfigSchema.parse(loaded);
      expect(parsed.presets).toEqual(["my-team"]);
      expect(parsed.mcp).toBeUndefined();
      expect(parsed.agents).toBeUndefined();
    });

    it("falls back to base preset when given blank input", () => {
      const content = renderConfigTemplate("   ", false);
      expect(content).toContain('presets: ["base"]');
    });
  });
});
