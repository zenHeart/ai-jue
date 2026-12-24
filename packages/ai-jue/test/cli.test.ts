import { describe, it, expect, vi, beforeEach } from "vitest";
import { handler as initHandler } from "../src/commands/init";
import fs from "fs";
import path from "path";
import readline from "readline";
import { logger } from "../src/logger";

vi.mock("fs");
vi.mock("readline");
vi.mock("../src/logger");
vi.mock("../src/i18n", () => ({
  t: (key: string) => key,
  initI18n: vi.fn(),
}));
vi.mock("../src/adapter-discovery", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/adapter-discovery")>(),
  findAdapterPackageNames: vi.fn(async () => []),
  loadAdapterCatalog: vi.fn(() => ({ entries: [] })),
  resolveAdapterAlias: vi.fn((value: string) => value),
}));
vi.mock("../src/extension-loader", () => ({
  loadAdapterSelection: vi.fn(),
}));
vi.mock("../src/canonical-writer", () => ({
  writeCanonicalDocument: vi.fn(),
}));

describe("init command", () => {
  let questionCallback: (answer: string) => void;

  beforeEach(() => {
    vi.resetAllMocks();

    // Mock readline to capture callback
    const rlMock = {
      question: vi.fn((q, cb) => {
        questionCallback = cb;
      }),
      close: vi.fn(),
    };
    (readline.createInterface as any).mockReturnValue(rlMock);

    // Mock fs
    (fs.existsSync as any).mockReturnValue(false);
    (fs.writeFileSync as any).mockImplementation(() => {});
    (fs.mkdirSync as any).mockImplementation(() => {});
  });

  it("should create jue.config.js and .agents directory when user answers Y", async () => {
    const promise = initHandler({} as any);

    // Wait for first question
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readline.createInterface().question).toHaveBeenCalledWith(
      expect.stringContaining("commands.init.ask_create_config"),
      expect.any(Function),
    );
    questionCallback("Y");

    // Wait for second question
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readline.createInterface().question).toHaveBeenCalledWith(
      expect.stringContaining("commands.init.ask_preset"),
      expect.any(Function),
    );
    questionCallback("base");

    // Wait for third question
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readline.createInterface().question).toHaveBeenCalledWith(
      expect.stringContaining("commands.init.ask_create_dir"),
      expect.any(Function),
    );
    questionCallback("Y");

    await promise;

    expect(fs.writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining("jue.config.js"),
      expect.stringContaining('presets: ["base"]'),
      { flag: "wx" },
    );
    const writtenConfigCall = (fs.writeFileSync as any).mock.calls.find(
      ([filePath]: [string]) => filePath.endsWith("jue.config.js"),
    );
    expect(writtenConfigCall).toBeDefined();
    expect(writtenConfigCall[1]).toContain("module.exports = {");
    expect(writtenConfigCall[1]).not.toContain("@type");
    expect(writtenConfigCall[1]).not.toContain("import('ai-jue')");
    expect(fs.mkdirSync).toHaveBeenCalledWith(expect.stringContaining(".agents"));
    expect(logger.success).toHaveBeenCalledWith("commands.init.created_config");
  });

  it("should generate ESM export default in jue.config.js when package.json has type module", async () => {
    (fs.existsSync as any).mockImplementation((p: string) =>
      String(p).endsWith("package.json"),
    );
    (fs.readFileSync as any).mockReturnValue(JSON.stringify({ type: "module" }));

    const promise = initHandler({} as any);

    // 1. Create jue.config.js?
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("Y");

    // 2. Preset name (uninstalled preset triggers install prompt)
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("team");

    // 3. Install preset jue-preset-team?
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("n");

    // 4. Create .agents directory?
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("n");

    await promise;

    const writtenConfigCall = (fs.writeFileSync as any).mock.calls.find(
      ([filePath]: [string]) => filePath.endsWith("jue.config.js"),
    );
    expect(writtenConfigCall).toBeDefined();
    expect(writtenConfigCall[0]).not.toMatch(/ai\.config\.cjs$/);
    expect(writtenConfigCall[1]).toContain("export default {");
    expect(writtenConfigCall[1]).not.toContain("module.exports");
    expect(writtenConfigCall[1]).toContain('presets: ["team"]');
    expect(writtenConfigCall[1]).not.toContain("@type");
  });

  it("should skip creation if user answers n", async () => {
    const promise = initHandler({} as any);

    // Create jue.config.js? n
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("n");

    // Create .agents directory? n
    await new Promise((resolve) => setTimeout(resolve, 0));
    questionCallback("n");

    await promise;

    expect(fs.writeFileSync).not.toHaveBeenCalled();
    expect(fs.mkdirSync).not.toHaveBeenCalled();
  });
});
