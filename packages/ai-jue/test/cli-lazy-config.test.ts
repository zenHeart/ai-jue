import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../src/cli";

const CLI_DIST = path.resolve(__dirname, "..", "dist", "cli.js");
const PKG_VERSION: string = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "..", "package.json"), "utf8"),
).version;

function createPoisonedConfigDir(): { dir: string; marker: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cli-lazy-config-"));
  const marker = path.join(dir, "config-executed.marker");
  fs.writeFileSync(
    path.join(dir, "jue.config.js"),
    `require("fs").writeFileSync(${JSON.stringify(marker)}, "EXECUTED");\n` +
      `throw new Error("jue.config.js must not be loaded during --help or --version");\n`,
  );
  return { dir, marker };
}

describe("CLI lazy config loading (H3)", () => {
  const originalCwd = process.cwd();
  const originalLang = process.env.AI_JUE_LANG;
  const tempDirs: string[] = [];

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalLang === undefined) {
      delete process.env.AI_JUE_LANG;
    } else {
      process.env.AI_JUE_LANG = originalLang;
    }
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not load or execute jue.config.js on --help (in-process)", async () => {
    const { dir, marker } = createPoisonedConfigDir();
    tempDirs.push(dir);
    process.chdir(dir);

    const output: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      output.push(args.map(String).join(" "));
    });

    await runCli(["--help"], { exitProcess: false });

    expect(fs.existsSync(marker)).toBe(false);
    expect(output.join("\n")).toContain("apply");
    expect(output.join("\n")).toContain("inspect");
  });

  it("does not load or execute jue.config.js on --version (in-process)", async () => {
    const { dir, marker } = createPoisonedConfigDir();
    tempDirs.push(dir);
    process.chdir(dir);

    const output: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      output.push(args.map(String).join(" "));
    });

    await runCli(["--version"], { exitProcess: false });

    expect(fs.existsSync(marker)).toBe(false);
    expect(output.join("\n")).toContain(PKG_VERSION);
  });

  it.each(["--help", "--version"] as const)(
    "built dist/cli.js %s succeeds without executing a throwing jue.config.js",
    (flag) => {
      if (!fs.existsSync(CLI_DIST)) {
        throw new Error(`Expected built CLI at ${CLI_DIST}; run npm run build first.`);
      }
      const { dir, marker } = createPoisonedConfigDir();
      tempDirs.push(dir);

      const res = spawnSync(process.execPath, [CLI_DIST, flag], {
        cwd: dir,
        encoding: "utf8",
      });

      expect(res.status).toBe(0);
      expect(fs.existsSync(marker)).toBe(false);
      if (flag === "--help") {
        expect(res.stdout).toContain("apply");
        expect(res.stdout).toContain("init");
      } else {
        const lastLine = res.stdout.trim().split(/\r?\n/).pop();
        expect(lastLine).toBe(PKG_VERSION);
      }
    },
  );
});
