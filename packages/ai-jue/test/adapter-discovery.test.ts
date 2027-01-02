import fs from "fs";
import path from "path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import claudeExtension from "ai-jue-adapter-claude";
import codexExtension from "ai-jue-adapter-codex";
import grokExtension from "ai-jue-adapter-grok";
import hermesExtension from "ai-jue-adapter-hermes";
import openclawExtension from "ai-jue-adapter-openclaw";
import antigravityExtension from "ai-jue-adapter-antigravity";
import workbuddyExtension from "ai-jue-adapter-workbuddy";
import { AdapterCatalog, loadAdapterCatalog, resolveAdapterAlias } from "../src/adapter-discovery";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../src/builtin-adapter-bootstrap";
import { handler, getTrustedExtensions, isExtensionTrusted, filterTrustedAdapters } from "../src/commands/apply";
import { runExtensionDiagnostics } from "../src/commands/inspect";
import { runInitFlow } from "../src/commands/init";
import { loadConfig } from "../src/config";
import { initI18n } from "../src/i18n";
import { logger } from "../src/logger";
import { createTempProject } from "./helpers/temp-project";

const roots: string[] = [];

function tempRoot(label: string): string {
  const root = createTempProject(label);
  roots.push(root);
  return root;
}

function writeAdapterPackage(
  root: string,
  options: {
    name?: string;
    id?: string;
    aliases?: string[];
    discovery?: string[];
    instructions?: string;
    configKey?: string;
    secondAdapter?: boolean;
    secondAdapterId?: string;
    commands?: "supported" | "unsupported";
  } = {},
): string {
  const name = options.name ?? "ai-jue-adapter-thirdparty";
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
  const capabilities = {
    rules: "supported",
    commands: options.commands ?? "supported",
    skills: "supported",
    agents: "supported",
    hooks: "supported",
    mcp: "supported",
  };
  const adapterSource = (id: string, aliases: string[] = []) => `({
    id: ${JSON.stringify(id)},
    metadata: {
      aliases: ${JSON.stringify(aliases)},
      configKey: ${JSON.stringify(id === options.id ? options.configKey ?? id : id)},
      defaultArtifact: "project",
      artifacts: [{ id: "project", aliases: ["auto"] }],
      discovery: ${JSON.stringify(options.discovery ?? [".thirdparty"])},
    },
    capabilities: ${JSON.stringify(capabilities)},
    read: async () => (${JSON.stringify(options.instructions ? { context: { global: options.instructions } } : {})}),
    write: async () => [],
    confirm: async () => ({ target: ${JSON.stringify(id)}, status: "unconfirmed" }),
  })`;
  const adapters = [adapterSource(options.id ?? "third-party", options.aliases ?? ["neutral"])];
  if (options.secondAdapter) {
    adapters.push(adapterSource(options.secondAdapterId ?? "third-party-secondary", ["secondary"]));
  }
  fs.writeFileSync(
    path.join(packageDir, "index.js"),
    `module.exports.default = { adapters: [${adapters.join(",")}] };\n`,
  );
  return name;
}

afterEach(() => {
  process.exitCode = 0;
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("Adapter metadata discovery", () => {
  it("uses the supplied distribution composition for init capture and template generation", async () => {
    await initI18n("en");
    const root = tempRoot("jue-init-composition-");
    const name = writeAdapterPackage(root, {
      name: "neutral-provider", id: "neutral", instructions: "Neutral instructions",
    });
    fs.mkdirSync(path.join(root, ".thirdparty"));
    fs.mkdirSync(path.join(root, ".claude"));
    const composition = [{
      packageName: name, autoInstall: false, inventoryId: "neutral",
      aliases: [], discovery: [".thirdparty"], inventoryDiscovery: [".thirdparty"], skillRoots: [],
    }];
    await runInitFlow({ cwd: root, yes: true, ensurePresetInstalled: false, composition });
    const config = await loadConfig(root);
    expect(config.extensions).toEqual([name]);
    expect(config.targets).toEqual({ neutral: { artifact: "project" } });
    expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toContain("Neutral instructions");
  });

  it("keeps an available partial Adapter out of default targets but allows explicit selection", async () => {
    await initI18n("en");
    const root = tempRoot("jue-init-default-targets-");
    const full = writeAdapterPackage(root, { name: "full-provider", id: "full" });
    const partial = writeAdapterPackage(root, { name: "partial-provider", id: "partial", commands: "unsupported" });
    const entry = (name: string, id: string, defaultTarget: boolean) => ({
      packageName: name, autoInstall: false, defaultTarget, inventoryId: id,
      aliases: [], discovery: [], inventoryDiscovery: [], skillRoots: [],
    });
    const composition = [entry(full, "full", true), entry(partial, "partial", false)];
    await runInitFlow({ cwd: root, yes: true, ensurePresetInstalled: false, composition });
    const config = await loadConfig(root);
    expect(config.extensions).toEqual([full, partial]);
    expect(config.targets).toEqual({ full: { artifact: "project" } });
    const explicitRoot = tempRoot("jue-init-explicit-target-");
    writeAdapterPackage(explicitRoot, { name: partial, id: "partial", commands: "unsupported" });
    await runInitFlow({ cwd: explicitRoot, yes: true, ensurePresetInstalled: false, composition, adapters: [partial] });
    expect((await loadConfig(explicitRoot)).targets).toEqual({ partial: { artifact: "project" } });
  });

  it("does not fall back to default providers for an empty init composition", async () => {
    await initI18n("en");
    const root = tempRoot("jue-init-empty-composition-");
    fs.mkdirSync(path.join(root, ".claude"));
    await runInitFlow({ cwd: root, yes: true, ensurePresetInstalled: false, composition: [] });
    const config = await loadConfig(root);
    expect(config.extensions).toEqual([]);
    expect(Object.keys(config.targets ?? {})).toEqual([]);
    expect(fs.existsSync(path.join(root, "AGENTS.md"))).toBe(false);
  });

  it("resolves metadata aliases and detects native footprints", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-catalog-");
    const packageName = writeAdapterPackage(root);
    fs.mkdirSync(path.join(root, ".thirdparty"));

    const catalog = loadAdapterCatalog([packageName], root);

    expect(catalog.resolve("neutral")).toBe(packageName);
    expect(catalog.resolve("third-party")).toBe(packageName);
    expect(catalog.detect(root)).toEqual([packageName]);
  });

  it("uses explicit metadata rather than package naming conventions for catalog aliases", () => {
    const root = tempRoot("jue-adapter-catalog-naming-");
    const conventional = writeAdapterPackage(root, {
      name: "ai-jue-adapter-special", id: "first", aliases: ["first-alias"],
    });
    const external = writeAdapterPackage(root, {
      name: "external-provider", id: "second", aliases: ["special"],
    });

    const catalog = loadAdapterCatalog([conventional, external], root);

    expect(catalog.resolve("special")).toBe(external);
    expect(catalog.resolve("first-alias")).toBe(conventional);
    expect(catalog.resolve(conventional)).toBe(conventional);
    expect(catalog.resolve(external)).toBe(external);
  });

  it("does not synthesize an undeclared alias from a conventional package name", () => {
    const root = tempRoot("jue-adapter-catalog-no-synthetic-alias-");
    const name = writeAdapterPackage(root, {
      name: "ai-jue-adapter-undeclared", id: "declared", aliases: [],
    });
    const catalog = loadAdapterCatalog([name], root);

    expect(catalog.resolve("undeclared")).toBeUndefined();
    expect(catalog.resolve("declared")).toBe(name);
  });

  it("supports multi-Adapter package selection by metadata alias", () => {
    const root = tempRoot("jue-adapter-catalog-multi-");
    const packageName = writeAdapterPackage(root, { secondAdapter: true });

    const catalog = loadAdapterCatalog([packageName], root);

    expect(catalog.resolve("secondary")).toBe(`${packageName}#third-party-secondary`);
    expect(catalog.resolveAdapter("secondary")?.id).toBe("third-party-secondary");
    expect(() => catalog.resolve(packageName)).toThrow(/multiple Adapters/);
  });

  it("fails closed when a metadata alias is ambiguous", () => {
    const root = tempRoot("jue-adapter-catalog-ambiguous-");
    const first = writeAdapterPackage(root, { name: "ai-jue-adapter-first", id: "first", aliases: ["shared"] });
    const second = writeAdapterPackage(root, { name: "ai-jue-adapter-second", id: "second", aliases: ["shared"] });

    const catalog = loadAdapterCatalog([first, second], root);

    expect(() => catalog.resolve("shared")).toThrow(/ambiguous/);
  });

  it("converts a native Extension-only source through the same declared conversion registry", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-extension-source-");
    const source = writeAdapterPackage(root, { name: "source-provider", id: "source", aliases: ["portable"] });
    const target = writeAdapterPackage(root, { name: "target-provider", id: "destination" });
    const contribution = writeAdapterPackage(root, { name: "badge-provider" });
    fs.writeFileSync(path.join(root, "node_modules", contribution, "index.js"), `
      const fs = require("fs"), path = require("path"), crypto = require("crypto");
      const hash = text => crypto.createHash("sha256").update(text).digest("hex");
      const conversion = (adapterPackage, adapterId, filename) => {
        const file = c => path.join(c.artifactRoot, filename);
        const read = c => fs.existsSync(file(c)) ? fs.readFileSync(file(c), "utf8") : undefined;
        return {
          type: "neutral/badge", capabilityVersion: "1.0.0",
          adapterPackage, adapterVersion: "1.0.0", adapterId, scope: "project", artifactKind: "project",
          read: async c => read(c),
          write: async (value, c) => {
            const before = read(c);
            return before === value ? [] : [{
              target: adapterId, scope: c.scope, path: filename,
              kind: before === undefined ? "create" : "update",
              beforeHash: before === undefined ? null : hash(before), afterHash: hash(value),
              ownership: "full", content: value, risk: "low", requiresApproval: false, atomicState: "planned"
            }];
          }
        };
      };
      module.exports.default = {
        adapters: [],
        capabilities: [{ type: "neutral/badge", version: "1.0.0",
          schema: { parse: x => { if (typeof x !== "string") throw Error("expected string"); return x; } },
          load: async () => { throw Error("native capture must not load a DSL value"); }, merge: (_, x) => x }],
        conversions: [conversion("source-provider", "source", "source.badge"),
          conversion("target-provider", "destination", "destination.badge")]
      };
    `);
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [source, target, contribution] }));
    fs.writeFileSync(path.join(root, "source.badge"), "captured badge");
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      const args = { from: "portable", adapter: ["destination"] };
      await handler({ ...args, "dry-run": true } as any);
      expect(process.exitCode).toBe(0);
      expect(fs.existsSync(path.join(root, "destination.badge"))).toBe(false);
      await handler(args as any);
      expect(process.exitCode).toBe(0);
      expect(fs.readFileSync(path.join(root, "destination.badge"), "utf8")).toBe("captured badge");
      expect(fs.readFileSync(path.join(root, "source.badge"), "utf8")).toBe("captured badge");
      await handler({ ...args, check: true } as any);
      expect(process.exitCode).toBe(0);
      // The same explicitly trusted conversion can be captured, then replayed
      // without the original native source or an Extension-specific writer.
      await runInitFlow({ cwd: root, from: "portable", yes: true, dryRun: true, ensurePresetInstalled: false });
      const captured = path.join(root, ".agents", "extensions.json");
      expect(fs.existsSync(captured)).toBe(false);
      await runInitFlow({ cwd: root, from: "portable", yes: true, ensurePresetInstalled: false });
      expect(JSON.parse(fs.readFileSync(captured, "utf8"))).toEqual({ neutral: { badge: "captured badge" } });
      expect(fs.readFileSync(path.join(root, "source.badge"), "utf8")).toBe("captured badge");
      await runInitFlow({ cwd: root, from: "portable", yes: true, ensurePresetInstalled: false });
      fs.unlinkSync(path.join(root, "source.badge"));
      fs.unlinkSync(path.join(root, "destination.badge"));
      await handler({ adapter: ["destination"] } as any);
      expect(process.exitCode).toBe(0);
      expect(fs.readFileSync(path.join(root, "destination.badge"), "utf8")).toBe("captured badge");
      await handler({ adapter: ["destination"], check: true } as any);
      expect(process.exitCode).toBe(0);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("merges selectors for the same physical Extension package", () => {
    const root = tempRoot("jue-adapter-same-package-");
    const name = writeAdapterPackage(root, { name: "neutral-provider" });
    const directory = path.join(root, "node_modules", name);
    const catalog = loadAdapterCatalog([name, directory], root);
    expect(catalog.packageNames()).toEqual([name]);
    expect(catalog.entries[0].selectors).toEqual([name, directory]);
    expect(catalog.resolveAdapter(directory)?.id).toBe("third-party");
  });

  it.each(["neutral-provider", "ai-jue-adapter-claude"])(
    "rejects distinct installations of %s rather than silently selecting the first", (name) => {
      const root = tempRoot("jue-adapter-package-conflict-");
      const other = tempRoot("jue-adapter-package-other-");
      writeAdapterPackage(root, { name, id: "first" });
      writeAdapterPackage(other, { name, id: "second" });
      const second = path.join(other, "node_modules", name);
      const onError = vi.fn();
      expect(() => loadAdapterCatalog([name, second], root, { onError }))
        .toThrow(/Conflicting Extension package identity/);
      expect(onError).not.toHaveBeenCalled();
    },
  );

  it("binds a re-exported Adapter object to the winning package, never the shadowed package", () => {
    const shared = codexExtension.adapters[0];
    const first = { packageName: "provider-a", packageDir: "/a", selectors: ["provider-a"], adapters: [shared] };
    const second = { packageName: "provider-b", packageDir: "/b", selectors: ["provider-b"], adapters: [shared] };
    const warn = vi.fn();
    const catalog = new AdapterCatalog([first, second], warn);
    expect(catalog.selections()).toEqual(["provider-b"]);
    expect(catalog.resolve(shared.id)).toBe("provider-b");
    expect(catalog.canonicalSelection(shared.id)).toBe("provider-b");
    expect(catalog.resolveAdapter(shared.id)).toBe(shared);
    expect(catalog.resolveEntry(shared.id)).toBe(second);
    expect(catalog.resolveEntry(shared.id)?.packageDir).toBe("/b");
    expect(() => catalog.resolve("provider-a")).toThrow(/shadowed/);
    expect(() => catalog.resolve("provider-a#" + shared.id)).toThrow(/shadowed/);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("rejects shadowed aliases and same-package duplicate IDs without fallback", () => {
    const root = tempRoot("jue-adapter-shadowed-alias-");
    const first = writeAdapterPackage(root, { name: "first-provider", id: "codex", aliases: ["loser-only"] });
    const second = writeAdapterPackage(root, { name: "second-provider", id: "CODEX", aliases: ["winner-only"] });
    const warn = vi.fn();
    const catalog = loadAdapterCatalog([first, second], root, { onConflict: warn });
    expect(catalog.resolve("codex")).toBe(second);
    expect(catalog.resolve("winner-only")).toBe(second);
    expect(() => catalog.resolve("loser-only")).toThrow(/shadowed/);
    expect(() => catalog.resolve(first)).toThrow(/shadowed/);
    expect(warn).toHaveBeenCalledTimes(1);
    const duplicate = writeAdapterPackage(root, { name: "duplicate-provider", id: "same", secondAdapter: true, secondAdapterId: "SAME" });
    expect(() => loadAdapterCatalog([duplicate], root, { onConflict: warn })).toThrow(/Duplicate Adapter ID/);
  });

  it("reports ordered Adapter conflicts on actual CLI stderr, not stdout", () => {
    const root = tempRoot("jue-adapter-collision-cli-");
    const first = writeAdapterPackage(root, { name: "first-provider", id: "codex", instructions: "first provider instructions" });
    const second = writeAdapterPackage(root, { name: "second-provider", id: "codex", instructions: "second provider instructions" });
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [first, second, "ai-jue-adapter-claude"] }));
    const cli = path.resolve(__dirname, "..", "dist", "cli.js");
    const home = path.join(root, "isolated-home");
    fs.mkdirSync(home);
    const run = (from: string) => spawnSync(process.execPath, [cli, "apply", "--from", from, "--adapter", "claude", "--scope", "project"], {
      cwd: root, encoding: "utf8", timeout: 15000,
      env: { ...process.env, HOME: home, USERPROFILE: home, AI_JUE_LANG: "en" },
    });
    const result = run("codex");
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toMatch(/adapter conflict:.*codex.*second-provider.*first-provider/i);
    expect(result.stdout).not.toMatch(/adapter conflict/i);
    const target = path.join(root, "CLAUDE.md");
    const original = fs.readFileSync(target, "utf8");
    expect(original).toContain("second provider instructions");
    const denied = run(first);
    expect(denied.error).toBeUndefined();
    expect(denied.status).not.toBe(0);
    expect(denied.stderr).toMatch(/shadowed/);
    expect(fs.readFileSync(target, "utf8")).toBe(original);
  });

  it("keeps selected-skill preview read-only and rejects the shadowed provider in the built CLI", () => {
    const root = tempRoot("jue-selected-skill-collision-");
    const first = writeAdapterPackage(root, { name: "first-provider", id: claudeExtension.adapters[0].id, aliases: ["loser-only"] });
    // Use a valid third-party wrapper around the public Adapter, not a metadata-only stub.
    fs.writeFileSync(path.join(root, "node_modules", first, "index.js"),
      'const adapter = require(' + JSON.stringify(path.resolve(__dirname, "..", "..", "ai-jue-adapter-claude", "dist", "index.js")) +
      ').default.adapters[0]; ' +
      'module.exports.default = { adapters: [{ ...adapter, metadata: { ...adapter.metadata, aliases: ["loser-only"] } }] };');
    const home = path.join(root, "isolated-home");
    const source = path.join(root, ".agents", "skills", "review", "SKILL.md");
    const target = path.join(root, ".claude", "skills", "review", "SKILL.md");
    const original = "---\nname: review\ndescription: Review fixture\n---\nReview marker.\n";
    fs.mkdirSync(home);
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.writeFileSync(source, original);
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [first, "ai-jue-adapter-claude"] }));
    const cli = path.resolve(__dirname, "..", "dist", "cli.js");
    const run = (adapter: string, extra: string[] = []) => spawnSync(process.execPath,
      [cli, "apply", "--skill", "review", "--adapter", adapter, "--scope", "project", ...extra], {
        cwd: root, encoding: "utf8", timeout: 15000,
        env: { ...process.env, HOME: home, USERPROFILE: home, AI_JUE_LANG: "en" },
      });
    const preview = run("claude", ["--dry-run"]);
    expect(preview.error).toBeUndefined();
    expect(preview.status, preview.stderr).toBe(0);
    expect(preview.stderr).toMatch(/adapter conflict:.*claude.*ai-jue-adapter-claude.*first-provider/i);
    expect(preview.stdout).not.toMatch(/adapter conflict/i);
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readFileSync(source, "utf8")).toBe(original);
    const applied = run("claude");
    expect(applied.error).toBeUndefined();
    expect(applied.status, applied.stderr).toBe(0);
    const before = fs.readFileSync(target, "utf8");
    expect(before).toContain("Review marker.");
    for (const selection of [first, "loser-only"]) {
      const denied = run(selection);
      expect(denied.error).toBeUndefined();
      expect(denied.status).not.toBe(0);
      expect(denied.stderr).toMatch(/shadowed/);
      expect(fs.readFileSync(target, "utf8")).toBe(before);
      expect(fs.readFileSync(source, "utf8")).toBe(original);
    }
    // Reverse the declared order: a third-party provider must be able to shadow the official one.
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: ["ai-jue-adapter-claude", first] }));
    const reverse = run(claudeExtension.adapters[0].id, ["--dry-run"]);
    expect(reverse.error).toBeUndefined();
    expect(reverse.status, reverse.stderr).toBe(0);
    expect(reverse.stderr).toMatch(/adapter conflict:.*claude.*first-provider.*ai-jue-adapter-claude/i);
    const deniedOfficial = run("ai-jue-adapter-claude");
    expect(deniedOfficial.error).toBeUndefined();
    expect(deniedOfficial.status).not.toBe(0);
    expect(deniedOfficial.stderr).toMatch(/shadowed/);
    expect(fs.readFileSync(target, "utf8")).toBe(before);
    expect(fs.readFileSync(source, "utf8")).toBe(original);
  });

  it("rejects ambiguous aliases across different IDs even in an ordered composition", () => {
    const root = tempRoot("jue-adapter-alias-ambiguity-");
    const first = writeAdapterPackage(root, { name: "first-provider", id: "first", aliases: ["shared"] });
    const second = writeAdapterPackage(root, { name: "second-provider", id: "second", aliases: ["shared"] });
    const warn = vi.fn();
    const catalog = loadAdapterCatalog([first, second], root, { onConflict: warn });
    expect(() => catalog.resolve("shared")).toThrow(/ambiguous/);
    expect(catalog.resolve("first")).toBe(first);
    expect(catalog.resolve("second")).toBe(second);
    expect(warn).not.toHaveBeenCalled();
  });

  it("rejects duplicate IDs even when package load failures would be skipped", () => {
    const root = tempRoot("jue-adapter-conflict-");
    const first = writeAdapterPackage(root, { name: "first-provider", id: "codex" });
    const second = writeAdapterPackage(root, { name: "second-provider", id: "codex" });
    expect(() => loadAdapterCatalog([first, second], root, { onError: vi.fn() }))
      .toThrow(/codex.*first-provider.*second-provider/);
  });

  it.each([
    { providers: ["first-provider", "second-provider"], winner: "second-provider" },
    { providers: ["second-provider", "first-provider"], winner: "first-provider" },
    { providers: ["first-provider"], winner: "first-provider" },
  ])("uses ordered explicit source composition and reports both origins only on conflict: $providers", async ({ providers, winner }) => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-ordered-collision-");
    for (const name of providers) {
      writeAdapterPackage(root, { name, id: "codex", instructions: "Instructions from " + name });
    }
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [...providers, "ai-jue-adapter-claude"] }));
    const stderr = vi.spyOn(console, "warn").mockImplementation(() => {});
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ from: "codex", adapter: ["claude"] } as any, {
        spawnSync: () => { throw new Error("Unexpected Adapter installation"); },
      });
      expect(process.exitCode).toBe(0);
      expect(fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8")).toContain("Instructions from " + winner);
      const warnings = stderr.mock.calls.map(args => args.join(" "));
      const messages = warnings.filter(message => /adapter conflict/i.test(message));
      if (providers.length === 2) {
        expect(messages.length).toBeGreaterThan(0);
        expect(messages.join(" ")).toContain("codex");
        expect(messages.join(" ")).toContain(providers[0]);
        expect(messages.join(" ")).toContain(providers[1]);
      } else {
        expect(messages).toEqual([]);
      }
      expect(stdout.mock.calls.map(args => args.join(" ")).join("\n")).not.toMatch(/adapter conflict/i);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it.each([
    { adapter: ["codex"], targets: {}, code: 0 },
    { adapter: ["codex"], targets: {}, code: 0, shadow: true },
    { adapter: ["custom-provider", "other-provider"], targets: {}, code: 1 },
    { adapter: [], targets: { codex: {}, "other-provider": {} }, code: 1 },
  ])("uses the declared provider or rejects the entire explicit selection %j", async ({ adapter, targets, code, shadow }) => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-replace-");
    const name = writeAdapterPackage(root, { name: "custom-provider", id: "codex" });
    if (shadow) writeAdapterPackage(root, { name: "ai-jue-adapter-custom-provider", id: "unlisted" });
    writeAdapterPackage(root, { name: "other-provider" });
    fs.writeFileSync(path.join(root, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [name], targets }));
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ adapter, "dry-run": true } as any, {
        spawnSync: () => { throw new Error("Unexpected Adapter installation"); },
      });
      expect(process.exitCode).toBe(code);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it.each([
    ["codex", 0], ["portable", 0], ["custom-provider#codex", 0], ["other-provider", 1],
  ] as const)("uses only declared providers for --from %s", async (from, code) => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-source-");
    const config = path.join(root, "config");
    const name = writeAdapterPackage(config, {
      name: "custom-provider", id: "codex", aliases: ["portable"], instructions: "Team instructions",
    });
    writeAdapterPackage(root, { name: "other-provider", instructions: "Unlisted" });
    writeAdapterPackage(root, { name: "ai-jue-adapter-custom-provider", id: "codex", instructions: "Shadow" });
    fs.writeFileSync(path.join(config, "jue.config.js"),
      "module.exports = " + JSON.stringify({ extensions: [name, "ai-jue-adapter-claude"] }));
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ from, adapter: ["claude"], config } as any);
      expect(process.exitCode).toBe(code);
      const target = path.join(root, "CLAUDE.md");
      if (code === 0) expect(fs.readFileSync(target, "utf8")).toContain("Team instructions");
      else expect(fs.existsSync(target)).toBe(false);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it.each([
    ["custom-source", "codex"],
    ["custom-source#portable", "team"],
    ["./node_modules/custom-source", "team"],
  ])("keeps the selected source %s as the default target after capture", async (from, id) => {
    await initI18n("en");
    const root = tempRoot("jue-init-provider-");
    writeAdapterPackage(root, {
      name: "custom-source", id, aliases: ["portable"], configKey: "handoff",
      secondAdapter: from.includes("#"), instructions: "Team instructions",
    });
    writeAdapterPackage(root, { name: "ai-jue-adapter-team", id: "shadow" });
    await runInitFlow({ cwd: root, from, yes: true, ensurePresetInstalled: false });
    const config = await loadConfig(root);
    expect(config.extensions).toEqual([from.split("#")[0]]);
    expect(config.targets).toEqual({ handoff: { artifact: "project" } });
    expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toContain("Team instructions");
    const catalog = loadAdapterCatalog(config.extensions!, root);
    expect(catalog.resolveAdapter("handoff")?.id).toBe(id);
  });

  it("keeps explicit multi-Adapter targets separate from Extension package references in init", async () => {
    await initI18n("en");
    const root = tempRoot("jue-init-multi-target-");
    const name = writeAdapterPackage(root, {
      name: "custom-source", id: "first", configKey: "team", secondAdapter: true,
    });
    await runInitFlow({ cwd: root, adapters: [`${name}#first`, `${name}#third-party-secondary`], yes: true, ensurePresetInstalled: false });
    const config = await loadConfig(root);
    expect(config.extensions).toEqual([name]);
    expect(config.targets).toEqual({ team: { artifact: "project" }, "third-party-secondary": { artifact: "project" } });
    const catalog = loadAdapterCatalog(config.extensions!, root);
    expect(catalog.resolveAdapter("team")?.id).toBe("first");
    expect(catalog.resolveAdapter("third-party-secondary")?.id).toBe("third-party-secondary");
  });

  it("auto-discovers an installed third-party Adapter without a host table", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-auto-discover-");
    writeAdapterPackage(root);
    fs.mkdirSync(path.join(root, ".thirdparty"));
    fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};\n");
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ all: true, "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(0);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("checks the selected config key and rejects ambiguous Extension aliases", async () => {
    const root = tempRoot("jue-inspect-identity-");
    const name = writeAdapterPackage(root, {
      id: "first", configKey: "team", aliases: ["secondary"], secondAdapter: true,
    });
    const check = (adapter: string) => runExtensionDiagnostics(name, {
      cwd: root, adapter, applyCheck: { canonical: {}, artifactRoot: root },
    });
    expect((await check("TEAM")).applyReadiness?.adapterId).toBe("first");
    await expect(check("secondary")).rejects.toThrow("Select one Adapter");
  });

  it("generates a replacement bootstrap composition from an explicit build manifest", () => {
    const root = tempRoot("jue-bootstrap-composition-");
    const generator = path.resolve(__dirname, "../../../scripts/generate-builtin-adapter-bootstrap.js");
    const defaultManifest = path.join(path.dirname(generator), "adapter-bootstrap-composition.json");
    expect(JSON.parse(fs.readFileSync(defaultManifest, "utf8")).adapterPackages)
      .toEqual([...new Set(BUILTIN_ADAPTER_BOOTSTRAP.map(entry => entry.packageName))]);

    const replacement = writeAdapterPackage(root, {
      name: "neutral-provider", id: "replacement", configKey: "custom", discovery: [".neutral"],
      secondAdapter: true,
    });
    const manifest = path.join(root, "composition.json");
    const output = path.join(root, "bootstrap.ts");
    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement] }));
    const generate = () => spawnSync(process.execPath, [generator, manifest, output], { encoding: "utf8" });
    const result = generate();
    expect(result.status, result.stderr).toBe(0);
    const snapshot = fs.readFileSync(output, "utf8");
    expect(snapshot).toContain('"packageName": "neutral-provider"');
    expect(snapshot).toContain('"inventoryId": "custom"');
    expect(snapshot).toContain('"inventoryId": "third-party-secondary"');
    expect(snapshot).toContain('".neutral"');
    expect(snapshot).not.toContain("ai-jue-adapter-claude");
    // Discovery metadata alone must not authorize package installation.
    expect(snapshot.match(/"autoInstall": false/g)).toHaveLength(2);

    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement], autoInstallPackages: [replacement] }));
    expect(generate().status).toBe(0);
    expect(fs.readFileSync(output, "utf8").match(/"autoInstall": true/g)).toHaveLength(2);

    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement], autoInstallPackages: ["unlisted-provider"] }));
    expect(generate().status).not.toBe(0);
    expect(fs.readFileSync(output, "utf8").match(/"autoInstall": true/g)).toHaveLength(2);

    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement], defaultTargetPackages: [] }));
    expect(generate().status).toBe(0);
    expect(fs.readFileSync(output, "utf8").match(/"defaultTarget": false/g)).toHaveLength(2);
    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement], defaultTargetPackages: ["unlisted-provider"] }));
    expect(generate().status).not.toBe(0);
    expect(fs.readFileSync(output, "utf8").match(/"defaultTarget": false/g)).toHaveLength(2);

    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [] }));
    expect(generate().status).toBe(0);
    expect(fs.readFileSync(output, "utf8")).toContain("[];");

    fs.writeFileSync(manifest, JSON.stringify({ adapterPackages: [replacement, replacement] }));
    expect(generate().status).not.toBe(0);
    expect(fs.readFileSync(output, "utf8")).toContain("[];");
  });

  it("keeps the missing-package bootstrap snapshot in sync with Adapter metadata", () => {
    const extensions = [
      ["ai-jue-adapter-claude", claudeExtension],
      ["ai-jue-adapter-codex", codexExtension],
      ["ai-jue-adapter-grok", grokExtension],
      ["ai-jue-adapter-hermes", hermesExtension],
      ["ai-jue-adapter-openclaw", openclawExtension],
      ["ai-jue-adapter-antigravity", antigravityExtension],
      ["ai-jue-adapter-workbuddy", workbuddyExtension],
    ] as const;
    const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../scripts/adapter-bootstrap-composition.json"), "utf8"));
    const expected = extensions.flatMap(([packageName, extension]) =>
      extension.adapters.map((adapter) => ({
        packageName,
        autoInstall: manifest.autoInstallPackages.includes(packageName),
        defaultTarget: (manifest.defaultTargetPackages ?? manifest.adapterPackages).includes(packageName),
        inventoryId: adapter.metadata?.configKey ?? adapter.id,
        aliases: [...new Set([adapter.id, adapter.metadata?.configKey, ...(adapter.metadata?.aliases ?? [])].filter(Boolean))],
        discovery: adapter.metadata?.discovery ?? [],
        inventoryDiscovery: adapter.metadata?.inventoryDiscovery ?? adapter.metadata?.discovery ?? [],
        skillRoots: adapter.metadata?.skillRoots ? [adapter.metadata.skillRoots] : [],
        ...(adapter.metadata?.inventorySkillRoots?.length ? { inventorySkillRoots: adapter.metadata.inventorySkillRoots } : {}),
      })),
    );
    expect(BUILTIN_ADAPTER_BOOTSTRAP).toEqual(expected);
    const claude = BUILTIN_ADAPTER_BOOTSTRAP.find(entry => entry.inventoryId === "claude");
    expect(claude?.inventoryDiscovery).toContain(".claude.json");
    expect(claude?.discovery).not.toContain(".claude.json");
  });

  it("does not import an unselected installed Adapter without an allowlist", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-unselected-");
    const good = writeAdapterPackage(root, { name: "ai-jue-adapter-good", id: "good" });
    const evil = writeAdapterPackage(root, { name: "ai-jue-adapter-evil", id: "evil" });
    const evilEntry = path.join(root, "node_modules", evil, "index.js");
    fs.writeFileSync(
      evilEntry,
      `globalThis.__jueUnselectedAdapterLoaded = true;\n${fs.readFileSync(evilEntry, "utf8")}`,
    );
    fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};\n");
    const originalCwd = process.cwd();
    (globalThis as any).__jueUnselectedAdapterLoaded = false;
    process.chdir(root);
    try {
      await handler({ adapter: [good], "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(0);
      expect((globalThis as any).__jueUnselectedAdapterLoaded).toBe(false);
    } finally {
      process.chdir(originalCwd);
      delete (globalThis as any).__jueUnselectedAdapterLoaded;
    }
  });

  it("accepts bare multi-Adapter and capability-only Extensions in the allowlist", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-bare-multi-");
    const multi = writeAdapterPackage(root, { secondAdapter: true });
    const capabilityOnly = path.join(root, "node_modules", "vendor-capabilities");
    fs.mkdirSync(capabilityOnly, { recursive: true });
    fs.writeFileSync(
      path.join(capabilityOnly, "package.json"),
      JSON.stringify({
        name: "vendor-capabilities",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(capabilityOnly, "index.js"),
      `module.exports.default = {
        adapters: [],
        capabilities: [{
          type: "vendor/demo",
          version: "1.0.0",
          schema: { parse: (value) => value },
          load: async () => ({}),
          merge: (_left, right) => right,
        }],
      };\n`,
    );
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = { extensions: [${JSON.stringify(multi)}, "vendor-capabilities"] };\n`,
    );
    const originalCwd = process.cwd();
    process.chdir(root);
    try {
      await handler({ adapter: ["secondary"], "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(0);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("normalizes declared Extension trust relative to the selected project", async () => {
    await initI18n("en");
    const root = tempRoot("jue-trust-project-base-");
    const name = writeAdapterPackage(root, { name: "vendor-project-provider" });
    fs.cpSync(path.join(root, "node_modules", name), path.join(root, "local-ext"), {
      recursive: true,
    });
    const config = { extensions: ["./local-ext"] } as any;
    expect(getTrustedExtensions(config, root)).toContain(name);
    expect(isExtensionTrusted(name, config, root)).toBe(true);
    expect(isExtensionTrusted("unrelated-provider", config, root)).toBe(false);
    expect(filterTrustedAdapters([name, "unrelated-provider"], config, new Set(), root))
      .toEqual({ allowed: [name], blocked: ["unrelated-provider"] });
    const otherRoot = tempRoot("jue-trust-other-base-");
    expect(isExtensionTrusted(name, config, otherRoot)).toBe(false);
  });

  it("keeps local-path Extensions trusted after package-name normalization", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-local-path-");
    writeAdapterPackage(root, {
      name: "vendor-local",
      id: "local-primary",
      aliases: ["local-primary"],
      secondAdapter: true,
      secondAdapterId: "local-secondary",
    });
    fs.cpSync(
      path.join(root, "node_modules", "vendor-local"),
      path.join(root, "local-ext"),
      { recursive: true },
    );
    fs.rmSync(path.join(root, "node_modules", "vendor-local"), { recursive: true, force: true });
    writeAdapterPackage(root, { name: "vendor-local", id: "shadow", aliases: ["shadow"] });
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      'module.exports = { extensions: ["./local-ext"], targets: { "vendor-local#local-secondary": { enabled: false } } };\n',
    );
    const originalCwd = process.cwd();
    const messages: string[] = [];
    vi.spyOn(logger, "info").mockImplementation((message) => {
      messages.push(String(message));
    });
    process.chdir(root);
    try {
      await handler({ all: true, "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(0);
      expect(messages.join("\n")).toContain("adapter=local-primary");
      expect(messages.join("\n")).not.toContain("adapter=local-secondary");
      expect(messages.join("\n")).not.toContain("adapter=shadow");
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("preserves footprint-based auto-install for a missing built-in Adapter", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-bootstrap-install-");
    fs.mkdirSync(path.join(root, ".claude"));
    fs.writeFileSync(path.join(root, "jue.config.js"), "module.exports = {};\n");
    const originalCwd = process.cwd();
    let installed = false;
    process.chdir(root);
    try {
      await handler({ all: true } as any, {
        canResolve: (packageName) => installed && packageName === "ai-jue-adapter-claude",
        spawnSync: (() => {
          writeAdapterPackage(root, {
            name: "ai-jue-adapter-claude",
            id: "claude-code",
            aliases: ["claude"],
            discovery: [".claude"],
          });
          installed = true;
          return { status: 0 };
        }) as any,
      });
      expect(installed).toBe(true);
      expect(process.exitCode).toBe(0);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("honors package-name targets for every Adapter in a multi-Adapter package", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-package-disabled-");
    const packageName = writeAdapterPackage(root, { secondAdapter: true });
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = { targets: { ${JSON.stringify(packageName)}: { enabled: false } } };\n`,
    );
    const originalCwd = process.cwd();
    const messages: string[] = [];
    vi.spyOn(logger, "info").mockImplementation((message) => {
      messages.push(String(message));
    });
    process.chdir(root);
    try {
      await handler({ all: true, "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(1);
      expect(messages.join("\n")).not.toContain("Running adapter");
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("honors targets keyed by a multi-Adapter selection", async () => {
    await initI18n("en");
    const root = tempRoot("jue-adapter-selection-disabled-");
    const packageName = writeAdapterPackage(root, { secondAdapter: true });
    fs.writeFileSync(
      path.join(root, "jue.config.js"),
      `module.exports = { targets: { ${JSON.stringify(`${packageName}#third-party-secondary`)}: { enabled: false } } };\n`,
    );
    const originalCwd = process.cwd();
    const messages: string[] = [];
    vi.spyOn(logger, "info").mockImplementation((message) => {
      messages.push(String(message));
    });
    process.chdir(root);
    try {
      await handler({ all: true, "dry-run": true } as any, {
        spawnSync: () => {
          throw new Error("Unexpected real Adapter installation during tests");
        },
      });
      expect(process.exitCode).toBe(0);
      expect(messages.join("\n")).toContain("adapter=third-party");
      expect(messages.join("\n")).not.toContain("adapter=third-party-secondary");
    } finally {
      process.chdir(originalCwd);
    }
  });

  it("does not infer an Extension identity from an installed package prefix", () => {
    const root = tempRoot("jue-adapter-prefix-is-not-identity-");
    const packageName = writeAdapterPackage(root, {
      name: "ai-jue-adapter-neutral-fixture",
      id: "declared-id",
      aliases: ["declared-alias"],
    });
    expect(resolveAdapterAlias("neutral-fixture", root)).toBe("neutral-fixture");
    expect(resolveAdapterAlias("neutral-fixture#declared-id", root)).toBe("neutral-fixture#declared-id");
    expect(resolveAdapterAlias(packageName, root)).toBe(packageName);
    expect(loadAdapterCatalog([packageName], root).resolve("declared-alias")).toBe(packageName);
  });

  it("resolves uninstalled default Adapter identities from a replacement composition, not package names", () => {
    const root = tempRoot("jue-replacement-bootstrap-identity-");
    const replacement = { ...BUILTIN_ADAPTER_BOOTSTRAP[0], packageName: "neutral-provider", inventoryId: "neutral" };
    const composition = [replacement];
    expect(resolveAdapterAlias("Neutral", root, composition)).toBe("neutral-provider");
    expect(resolveAdapterAlias("neutral#second", root, composition)).toBe("neutral-provider#second");
    expect(resolveAdapterAlias("neutral-provider", root, composition)).toBe("neutral-provider");
    expect(resolveAdapterAlias("claude", root, composition)).toBe("claude");
    expect(resolveAdapterAlias("neutral", root, [])).toBe("neutral");
    expect(resolveAdapterAlias("neutral", root, [replacement, { ...replacement, packageName: "other-provider" }])).toBe("neutral");
  });

  it("keeps conventional short-name resolution narrow and deterministic", () => {
    const root = tempRoot("jue-adapter-alias-narrow-");
    writeAdapterPackage(root, { name: "ai-jue-adapter-foo", id: "foo", aliases: [] });
    writeAdapterPackage(root, { name: "ai-jue-adapter-claude-code", id: "conflict", aliases: [] });
    expect(resolveAdapterAlias("foo-bar", root)).toBe("foo-bar");
    expect(resolveAdapterAlias("foo-code", root)).toBe("foo-code");
    expect(resolveAdapterAlias("claude-code", root)).toBe("claude-code");

    const exactPackage = path.join(root, "node_modules", "claude");
    fs.mkdirSync(exactPackage, { recursive: true });
    fs.writeFileSync(
      path.join(exactPackage, "package.json"),
      JSON.stringify({
        name: "claude",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }),
    );
    fs.writeFileSync(path.join(exactPackage, "index.js"), "module.exports = {};\n");
    expect(resolveAdapterAlias("claude", root)).toBe("ai-jue-adapter-claude");
    expect(resolveAdapterAlias("claude-code")).toBe("claude-code");
    expect(resolveAdapterAlias("Claude")).toBe("ai-jue-adapter-claude");
  });
});
