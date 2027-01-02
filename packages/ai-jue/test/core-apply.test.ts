import fs from "fs";
import { execFileSync } from "node:child_process";
import { lockedPackages } from "../src/frozen";
import os from "os";
import path from "path";
import { stripVTControlCharacters } from "node:util";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  hashArtifactContent,
  CapabilityRegistry,
  type Adapter,
  type ArtifactChange,
} from "ai-jue-core";
import {
  collectCapabilityWarnings,
  executePrepared,
  prepareCoreAdapter,
  resolveAdapterWriteContext,
  runCoreAdapter,
} from "../src/core-apply";
import type { MergedConfig } from "../src/config";
import { initI18n } from "../src/i18n";
import { logger } from "../src/logger";
import { RESOLVED_EXTENSION_CAPABILITIES } from "../src/resolver";
import { loadAdapterSelection, loadCapabilityRegistry } from "../src/extension-loader";

beforeAll(async () => {
  await initI18n("en");
});

describe("runCoreAdapter apply scope", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
    process.exitCode = 0;
    vi.restoreAllMocks();
  });

  function tempRoot(label: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), label));
    roots.push(root);
    return root;
  }

  function change(scope: "project" | "user"): ArtifactChange {
    return {
      target: "fake",
      kind: "create",
      ownership: "full",
      scope,
      path: "notes.md",
      beforeHash: null,
      afterHash: hashArtifactContent("hello"),
      content: "hello",
      risk: "low",
      requiresApproval: false,
      atomicState: "planned",
    };
  }

  function fakeAdapter(overrides: Partial<Adapter> = {}): Adapter {
    return {
      id: "fake",
      capabilities: {
        rules: "unsupported",
        commands: "unsupported",
        skills: "unsupported",
        agents: "unsupported",
        hooks: "unsupported",
        mcp: "unsupported",
      },
      async read() {
        return {};
      },
      async write() {
        return [];
      },
      async confirm() {
        return { target: "fake", status: "unconfirmed" };
      },
      ...overrides,
    };
  }

  it("blocks deleting a preserved file and rechecks drift before a batch writes", async () => {
    const root = tempRoot("jue-kept-");
    const file = path.join(root, "notes.md");
    fs.writeFileSync(file, "original");
    const reader = fakeAdapter({ id: "reader", async write(_, context) {
      context.keepFile!("notes.md");
      return [];
    } });
    const remover = fakeAdapter({ id: "remover", async write() {
      return [{ ...change("project"), target: "remover", kind: "delete", content: undefined,
        beforeHash: hashArtifactContent("original"), afterHash: null }];
    } });
    const plans = await Promise.all([reader, remover].map(adapter => prepareCoreAdapter(adapter, {}, root, {})));
    await expect(executePrepared(plans, true)).rejects.toThrow(/notes.md/);
    await expect(executePrepared(plans.reverse())).rejects.toThrow(/notes.md/);
    expect(fs.readFileSync(file, "utf8")).toBe("original");
    fs.writeFileSync(file, "edited");
    await expect(executePrepared([plans[1]])).rejects.toThrow(/notes.md/);
    expect(fs.readFileSync(file, "utf8")).toBe("edited");
  });

  it("isolates preserved files by physical root and rejects escaped paths", async () => {
    const project = tempRoot("jue-project-"), home = tempRoot("jue-home-");
    fs.writeFileSync(path.join(project, "notes.md"), "original");
    const reader = (name: string) => fakeAdapter({ async write(_, context) {
      context.keepFile!(name);
      return [];
    } });
    await expect(prepareCoreAdapter(reader("../outside"), {}, project, {})).rejects.toThrow();
    const user = fakeAdapter({ supportedScopes: ["user"], async write() { return [change("user")]; } });
    const plans = await Promise.all([
      prepareCoreAdapter(reader("notes.md"), {}, project, {}),
      prepareCoreAdapter(user, {}, project, { scope: "user", userHome: home }),
    ]);
    await executePrepared(plans);
    expect(fs.readFileSync(path.join(project, "notes.md"), "utf8")).toBe("original");
    expect(fs.readFileSync(path.join(home, "notes.md"), "utf8")).toBe("hello");
  });

  it("rechecks a path-matched provider after loading its Adapter", async () => {
    const projectRoot = tempRoot("jue-path-provider-");
    const packageDir = path.join(projectRoot, "vendor", "provider");
    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(
      path.join(packageDir, "package.json"),
      JSON.stringify({
        name: "vendor-provider",
        version: "1.0.0",
        main: "index.js",
        peerDependencies: { "ai-jue-core": "^3.0.0" },
      }),
    );
    fs.writeFileSync(
      path.join(packageDir, "index.js"),
      `module.exports.default = {
        adapters: [{
          id: "unrelated",
          metadata: {
            configKey: "unrelated",
            defaultArtifact: "plugin",
            artifacts: [{ id: "plugin" }],
          },
          capabilities: {
            rules: "supported", commands: "supported", skills: "supported",
            agents: "supported", hooks: "supported", mcp: "supported",
          },
          read: async () => ({}),
          write: async (_canonical, context) => {
            return [{ content: JSON.stringify(context.pluginManifest) }];
          },
          confirm: async () => ({ target: "unrelated", status: "unconfirmed" }),
        }],
      };\n`,
    );
    const config = {
      tools: {
        openclaw: { bundleAdapter: "./vendor/provider" },
        provider: {
          pluginManifest: {
            name: "provider-pack",
            variables: { secret: { type: "string" } },
          },
        },
      },
    } as unknown as MergedConfig;

    const resolved = resolveAdapterWriteContext(
      fakeAdapter({ id: "openclaw", metadata: { configKey: "openclaw", defaultArtifact: "compatible-bundle", artifacts: [{ id: "compatible-bundle" }] } }),
      config,
      projectRoot,
      { artifactKind: "compatible-bundle", baseDir: projectRoot },
    );
    const changes = await resolved.writeContext.artifactWriter!({}, resolved.writeContext);
    const identity = JSON.parse(String(changes[0].content));
    expect(identity.name).toBe("jue-plugin");
    expect(identity.variables).toBeUndefined();
  });

  it("loads delegated Artifact writers lazily after Canonical validation", async () => {
    const projectRoot = tempRoot("jue-lazy-writer-");
    const adapter = fakeAdapter();
    const invalidConfig = {
      mcp: {
        servers: {
          leaked: { command: "node", env: { API_KEY: "sk-live-test-fixture" } },
        },
      },
      tools: { fake: { bundleAdapter: "./missing-delegate" } },
    } as unknown as MergedConfig;

    await expect(runCoreAdapter(adapter, invalidConfig, projectRoot, {
      baseDir: projectRoot,
    })).rejects.toThrow("must reference a runtime environment variable");

    const resolved = resolveAdapterWriteContext(
      adapter,
      { tools: { fake: { bundleAdapter: "./missing-delegate" } } } as unknown as MergedConfig,
      projectRoot,
      { baseDir: projectRoot },
    );
    expect(resolved.writeContext.artifactWriter).toBeTypeOf("function");
    await expect(resolved.writeContext.artifactWriter!({}, {
      artifactRoot: projectRoot,
      scope: "project",
      artifactKind: "plugin",
    })).rejects.toThrow();
  });

  it("checks frozen delegation before importing an undeclared package", async () => {
    const root = tempRoot("jue-frozen-writer-");
    const { writeContext } = resolveAdapterWriteContext(fakeAdapter(), {
      extensions: ["ai-jue-adapter-fake"],
      tools: { fake: { bundleAdapter: "ai-jue-adapter-claude" } },
    }, root, { frozen: true, baseDir: root });
    await expect(writeContext.artifactWriter!({}, writeContext)).rejects.toThrow("Declare the bundle Adapter");
  });

  it("uses an explicit Artifact root inside the shared resolver", () => {
    const projectRoot = tempRoot("jue-explicit-root-project-");
    const userHome = tempRoot("jue-explicit-root-home-");
    const explicitRoot = tempRoot("jue-explicit-root-artifact-");
    const adapter = fakeAdapter({ supportedScopes: ["project", "user"] });
    const resolved = resolveAdapterWriteContext(
      adapter,
      { targets: { fake: { scope: "user" } } } as unknown as MergedConfig,
      projectRoot,
      { scope: "user", userHome, artifactRoot: explicitRoot },
    );

    expect(resolved.artifactRoot).toBe(path.resolve(explicitRoot));
    expect(resolved.writeContext.artifactRoot).toBe(path.resolve(explicitRoot));
  });

  it("lets CLI scope override target config and writes only under the user root", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    let receivedContext: Record<string, unknown> | undefined;
    const adapter = fakeAdapter({
      supportedScopes: ["project", "user"],
      async write(_canonical, context) {
        receivedContext = context;
        return [change("user")];
      },
    });
    const config = { targets: { fake: { scope: "project" } } } as unknown as MergedConfig;

    const exitCode = await runCoreAdapter(adapter, config, projectRoot, {
      scope: "user",
      userHome,
    });

    expect(exitCode).toBe(0);
    expect(receivedContext).toMatchObject({
      artifactRoot: userHome,
      scope: "user",
      artifactKind: "project",
    });
    expect(receivedContext).not.toHaveProperty("projectRoot");
    expect(fs.readFileSync(path.join(userHome, "notes.md"), "utf8")).toBe("hello");
    expect(fs.existsSync(path.join(projectRoot, "notes.md"))).toBe(false);
  });

  it("treats an Adapter without supportedScopes metadata as project-only", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    const adapter = fakeAdapter({
      id: "project-only",
      async write() {
        return [change("user")];
      },
    });

    await expect(
      runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
        scope: "user",
        userHome,
      }),
    ).rejects.toThrow('does not support apply scope "user"');
    expect(fs.readdirSync(userHome)).toEqual([]);
  });

  it("rejects Plugin artifacts in user scope before invoking write", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    let called = false;
    const adapter = fakeAdapter({
      id: "claude-code",
      supportedScopes: ["project", "user"],
      async write() {
        called = true;
        return [];
      },
    });

    await expect(
      runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
        scope: "user",
        userHome,
        artifactKind: "plugin",
      }),
    ).rejects.toThrow('artifact kind "plugin"');
    expect(called).toBe(false);
  });

  it("resolves target-private config from the declared Adapter key", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    let receivedContext: Record<string, unknown> | undefined;
    const adapter = fakeAdapter({
      id: "claude-code",
      metadata: { configKey: "claude", defaultArtifact: "project", artifacts: [{ id: "project" }] },
      async write(_canonical, context) {
        receivedContext = context;
        return [];
      },
    });
    const config = {
      tools: { claude: { settingSources: ["user", "project"] } },
    } as unknown as MergedConfig;

    await runCoreAdapter(adapter, config, projectRoot, { dryRun: true });

    expect(receivedContext?.toolsConfig).toEqual({
      settingSources: ["user", "project"],
    });
  });

  it("makes Core reject an Adapter change stamped with the wrong scope", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    const adapter = fakeAdapter({
      supportedScopes: ["project", "user"],
      async write() {
        return [change("project")];
      },
    });

    await expect(
      runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
        scope: "user",
        userHome,
      }),
    ).rejects.toThrow('does not match authorized apply scope "user"');
    expect(fs.readdirSync(userHome)).toEqual([]);
  });

  it("distinguishes additions, updates and removals before writing", async () => {
    const root = tempRoot("jue-plan-");
    const beforeHash = hashArtifactContent("local");
    for (const file of ["edit.md", "remove.md"]) fs.writeFileSync(path.join(root, file), "local");
    const create = change("project");
    const adapter = fakeAdapter({
      async write() {
        return [
          create,
          { ...create, kind: "update", path: "edit.md", beforeHash },
          { ...create, kind: "delete", path: "remove.md", beforeHash, afterHash: null, content: undefined },
        ];
      },
    });
    const log = vi.spyOn(logger, "log");
    await runCoreAdapter(adapter, {} as MergedConfig, root, { dryRun: true });
    expect(log).toHaveBeenCalledWith("  + create notes.md");
    expect(log).toHaveBeenCalledWith("  ~ update edit.md");
    expect(log).toHaveBeenCalledWith("  - delete remove.md");
    expect(fs.readFileSync(path.join(root, "remove.md"), "utf8")).toBe("local");
  });

  it("logs one resolved target line before invoking the Adapter writer", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    const events: string[] = [];
    vi.spyOn(logger, "info").mockImplementation((message) => {
      events.push(stripVTControlCharacters(String(message)));
    });
    const adapter = fakeAdapter({
      supportedScopes: ["project", "user"],
      async write() {
        events.push("writer-called");
        return [];
      },
    });

    await runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
      dryRun: true,
      scope: "user",
      userHome,
    });

    expect(events[0]).toBe(
      `adapter=fake scope=user root=${path.resolve(userHome)} artifact=project`,
    );
    expect(events[1]).toBe("writer-called");
  });

  it("passes the resolved user target context and applied results to confirm", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    const userHome = tempRoot("jue-user-root-");
    let receivedContext: Record<string, unknown> | undefined;
    let receivedResults = 0;
    const messages: string[] = [];
    vi.spyOn(logger, "info").mockImplementation((message) => {
      messages.push(stripVTControlCharacters(String(message)));
    });
    const adapter = fakeAdapter({
      supportedScopes: ["project", "user"],
      async write() {
        return [change("user")];
      },
      async confirm(results, context) {
        receivedResults = results.length;
        receivedContext = context;
        return { target: "fake", status: "confirmed", evidence: "native fixture loaded" };
      },
    });

    const exitCode = await runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
      scope: "user",
      userHome,
    });

    expect(exitCode).toBe(0);
    expect(receivedResults).toBe(1);
    expect(receivedContext).toEqual({
      artifactRoot: path.resolve(userHome),
      scope: "user",
      artifactKind: "project",
    });
    expect(messages).toContain("fake: applied 1 change(s):");
    expect(messages).not.toContain("fake: 1 change(s) would be written:");
  });

  it.each([
    { observed: {}, expected: 1 },
    { observed: { neutral: { badge: "old" } }, expected: 1 },
    { observed: { neutral: { badge: "new" } }, expected: 0 },
  ].flatMap(test => [{ check: true, writes: false }, { check: false, writes: false }, { check: false, writes: true }].map(mode => ({ ...test, ...mode }))))("verifies Extension values against the target read contract (check=$check, writes=$writes, exit=$expected)", async ({ observed, expected, check, writes }) => {
    const root = tempRoot("jue-extension-check-");
    const registry = new CapabilityRegistry([{
      owner: "neutral-extension@1.0.0",
      registration: {
        type: "neutral/badge", version: "1.0.0",
        schema: { parse(value) {
          if (typeof value !== "string") throw Error("expected string");
          return value;
        } },
        load: async () => "new",
        merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new" } },
    });
    const read = vi.fn(async () => ({ extensions: observed }));
    const adapter = fakeAdapter({
      capabilities: { ...fakeAdapter().capabilities, "neutral/badge": "supported" },
      read,
      write: async () => writes ? [change("project")] : [],
    });
    const errors = vi.spyOn(logger, "error").mockImplementation(() => {});
    const result = await runCoreAdapter(adapter, config, root, { check, registry });

    expect(result).toBe(expected);
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ artifactRoot: root, scope: "project" }));
    if (expected !== 0) expect(errors.mock.calls.flat().join(" ")).toContain("neutral/badge");
    expect(fs.readdirSync(root)).toEqual(writes && expected === 0 ? ["notes.md"] : []);
  });

  it.each(["mutated", "unreadable"])("fails closed for %s Extension readback", async mode => {
    const root = tempRoot("jue-readback-");
    const registry = new CapabilityRegistry([{
      owner: "neutral-extension@1.0.0",
      registration: {
        type: "neutral/badge", version: "1.0.0",
        schema: { parse: value => value }, load: async () => "new", merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new" } },
    });
    const errors = vi.spyOn(logger, "error").mockImplementation(() => {});
    const adapter = fakeAdapter({
      capabilities: { ...fakeAdapter().capabilities, "neutral/badge": "supported" },
      write: async doc => {
        if (mode === "mutated") delete doc.extensions!.neutral.badge;
        return [];
      },
      read: async () => {
        if (mode === "unreadable") throw Error("private fixture details");
        return {};
      },
    });
    expect(await runCoreAdapter(adapter, config, root, { check: true, registry })).toBe(1);
    expect(errors.mock.calls.flat().join(" ")).not.toContain("private fixture details");
  });

  it("binds a separately installed trusted Extension to an unchanged Adapter in preview, apply and readback", async () => {
    const workspace = fs.realpathSync(tempRoot("jue-conversion-packages-"));
    const output = tempRoot("jue-conversion-output-");
    const pkg = (name: string, entry: string) => {
      const root = path.join(workspace, "vendor", name);
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({
        name, version: "1.0.0", main: "index.js", peerDependencies: { "ai-jue-core": "^3.0.0" },
      }));
      fs.writeFileSync(path.join(root, "index.js"), entry);
    };
    pkg("jue-extension-target", `
      module.exports.default = { adapters: [{
        id: "fake",
        capabilities: { rules: "unsupported", commands: "unsupported", skills: "unsupported",
          agents: "unsupported", hooks: "unsupported", mcp: "unsupported" },
        read: async () => ({}), write: async () => [],
        confirm: async () => ({ target: "fake", status: "confirmed" })
      }] };
    `);
    pkg("jue-extension-badge", `
      const fs = require("fs"), path = require("path"), crypto = require("crypto");
      const file = c => path.join(c.artifactRoot, "badge.txt");
      const hash = text => crypto.createHash("sha256").update(text).digest("hex");
      const read = c => fs.existsSync(file(c)) ? fs.readFileSync(file(c), "utf8") : undefined;
      module.exports.default = {
        adapters: [],
        capabilities: [{ type: "neutral/badge", version: "1.0.0",
          schema: { parse: x => { if (typeof x !== "string") throw Error("expected string"); return x; } },
          load: async () => "new", merge: (_, x) => x }],
        conversions: [{
          type: "neutral/badge", capabilityVersion: "1.0.0",
          adapterPackage: "jue-extension-target", adapterVersion: "1.0.0",
          adapterId: "fake", scope: "project", artifactKind: "project",
          read: async c => read(c),
          write: async (value, c) => {
            const before = read(c);
            return before === value ? [] : [{
              target: "fake", scope: c.scope, path: "badge.txt",
              kind: before === undefined ? "create" : "update",
              beforeHash: before === undefined ? null : hash(before), afterHash: hash(value),
              ownership: "full", content: value, risk: "low", requiresApproval: false, atomicState: "planned"
            }];
          }
        }]
      };
    `);
    const selection = "jue-extension-target";
    const packages = [selection, "jue-extension-badge"];
    const manifest = { dependencies: Object.fromEntries(packages.map(name => [name, "file:vendor/" + name])) };
    const lockEntries: Record<string, unknown> = { "": manifest };
    for (const name of packages) {
      const relative = "vendor/" + name;
      lockEntries[relative] = JSON.parse(fs.readFileSync(path.join(workspace, relative, "package.json"), "utf8"));
      lockEntries["node_modules/" + name] = { link: true, resolved: relative };
    }
    fs.writeFileSync(path.join(workspace, "package.json"), JSON.stringify(manifest));
    fs.writeFileSync(path.join(workspace, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: lockEntries }));
    const git = (...args: string[]) => execFileSync("git", ["-c", "core.hooksPath=" + os.devNull, ...args], { cwd: workspace });
    git("init", "-q");
    git("add", ".");
    git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
    fs.mkdirSync(path.join(workspace, "node_modules"));
    for (const name of packages) fs.symlinkSync(path.join(workspace, "vendor", name), path.join(workspace, "node_modules", name), "junction");
    const registry = loadCapabilityRegistry(packages, workspace);
    const adapter = loadAdapterSelection(selection, workspace);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new" } },
    });
    const options = { baseDir: workspace, registry, adapterSelection: selection };
    const prepared = await prepareCoreAdapter(adapter, config, output, { ...options, dryRun: true });
    expect(prepared.adapter.capabilities["neutral/badge"]).toBe("supported");
    expect(fs.readdirSync(output)).toEqual([]);
    expect(await runCoreAdapter(adapter, config, output, { ...options, dryRun: true })).toBe(0);
    expect(fs.readdirSync(output)).toEqual([]);
    expect(await runCoreAdapter(adapter, config, output, options)).toBe(0);
    expect(fs.readFileSync(path.join(output, "badge.txt"), "utf8")).toBe("new");
    expect(await runCoreAdapter(adapter, config, output, { ...options, check: true })).toBe(0);
    expect(await prepared.adapter.read({ artifactRoot: output, scope: "project", artifactKind: "project" }))
      .toEqual({ extensions: { neutral: { badge: "new" } } });
    expect(await prepared.adapter.confirm([], { artifactRoot: output, scope: "project", artifactKind: "project" }))
      .toMatchObject({ status: "unconfirmed" });
    expect(adapter.capabilities["neutral/badge"]).toBeUndefined();
    await expect(prepareCoreAdapter(adapter, config, output, { ...options, frozen: true }))
      .rejects.toThrow("Frozen conversion replay requires verified locked Extension packages");
    expect(fs.readFileSync(path.join(output, "badge.txt"), "utf8")).toBe("new");
    const frozenRegistry = loadCapabilityRegistry(packages, workspace, lockedPackages(workspace));
    const frozenOptions = { ...options, registry: frozenRegistry, frozen: true };
    expect(await runCoreAdapter(adapter, config, output, { ...frozenOptions, check: true })).toBe(0);
    fs.unlinkSync(path.join(output, "badge.txt"));
    expect(await runCoreAdapter(adapter, config, output, frozenOptions)).toBe(0);
    expect(fs.readFileSync(path.join(output, "badge.txt"), "utf8")).toBe("new");
    fs.appendFileSync(path.join(workspace, "vendor", packages[1], "index.js"), "\n// drift");
    expect(() => loadCapabilityRegistry(packages, workspace, lockedPackages(workspace))).toThrow("Frozen input");
  });

  it.each([
    { label: "apply", options: {} },
    { label: "dry-run", options: { dryRun: true } },
    { label: "check", options: { check: true } },
  ])("blocks explicitly unsupported Extension capabilities before planning in $label mode", async ({ options }) => {
    const root = tempRoot("jue-extension-unsupported-");
    const registry = new CapabilityRegistry([{
      owner: "neutral-extension@1.0.0",
      registration: {
        type: "neutral/badge", version: "1.0.0",
        schema: { parse: value => value },
        load: async () => "new",
        merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new" } },
    });
    const write = vi.fn(async () => []);
    const adapter = fakeAdapter({ write });
    adapter.capabilities = { ...adapter.capabilities, "neutral/badge": "unsupported" };
    await expect(prepareCoreAdapter(adapter, config, root, { ...options, registry })).rejects.toMatchObject({ exitCode: 2 });
    expect(write).not.toHaveBeenCalled();
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it("fails closed for an Extension Capability with no Adapter ownership", async () => {
    const root = tempRoot("jue-workflow-capability-ownership-");
    const registry = new CapabilityRegistry([{
      owner: "workflow-extension@1.0.0",
      registration: {
        type: "workflow/dispatch", version: "1.0.0",
        schema: { parse: value => value },
        load: async () => ({ id: "nightly" }),
        merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { workflow: { dispatch: { id: "nightly" } } },
    });
    const write = vi.fn(async () => []);
    const adapter = fakeAdapter({ write });

    await expect(prepareCoreAdapter(adapter, config, root, { registry }))
      .rejects.toMatchObject({ exitCode: 2 });
    expect(write).not.toHaveBeenCalled();
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it("drops an unowned Extension Capability only when skipUnsupported is explicit", async () => {
    const root = tempRoot("jue-workflow-capability-skip-");
    const registry = new CapabilityRegistry([{
      owner: "workflow-extension@1.0.0",
      registration: {
        type: "workflow/dispatch", version: "1.0.0",
        schema: { parse: value => value },
        load: async () => ({ id: "nightly" }),
        merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { workflow: { dispatch: { id: "nightly" } } },
    });
    const write = vi.fn(async () => []);
    const adapter = fakeAdapter({ write });

    const prepared = await prepareCoreAdapter(adapter, config, root, { registry, skipUnsupported: true });
    expect(write).toHaveBeenCalledWith(
      expect.not.objectContaining({ extensions: expect.anything() }),
      expect.anything(),
    );
    expect(prepared.extensionValues).toBeUndefined();
    expect(prepared.capabilityWarnings).toContainEqual({
      target: "fake", capability: "workflow/dispatch", level: "unsupported", count: 1,
    });
  });

  it("projects only explicitly skipped Extension types and preserves the others", async () => {
    const root = tempRoot("jue-extension-skip-");
    const registry = new CapabilityRegistry((["neutral/badge", "neutral/label"] as const).map(type => ({
      owner: "neutral-extension@1.0.0",
      registration: {
        type, version: "1.0.0",
        schema: { parse: value => value },
        load: async () => "new",
        merge: (_, right) => right,
      },
    })));
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new", label: "keep" } },
    });
    const write = vi.fn(async () => []);
    const adapter = fakeAdapter({ write });
    adapter.capabilities = {
      ...adapter.capabilities,
      "neutral/badge": "unsupported",
      "neutral/label": "supported",
    };
    const prepared = await prepareCoreAdapter(adapter, config, root, { registry, skipUnsupported: true });
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ extensions: { neutral: { label: "keep" } } }), expect.anything());
    expect(prepared.extensionValues).toEqual({ neutral: { label: "keep" } });
    expect(prepared.capabilityWarnings).toContainEqual({ target: "fake", capability: "neutral/badge", level: "unsupported", count: 1 });
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it("rolls back an otherwise successful target when another target fails Extension readback", async () => {
    const first = tempRoot("jue-extension-first-");
    const second = tempRoot("jue-extension-second-");
    const registry = new CapabilityRegistry([{
      owner: "neutral-extension@1.0.0",
      registration: {
        type: "neutral/badge", version: "1.0.0",
        schema: { parse: value => value },
        load: async () => "new",
        merge: (_, right) => right,
      },
    }]);
    const config = {} as MergedConfig;
    Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, {
      value: { neutral: { badge: "new" } },
    });
    const good = fakeAdapter({
      capabilities: { ...fakeAdapter().capabilities, "neutral/badge": "supported" },
      read: async () => ({ extensions: { neutral: { badge: "new" } } }),
      write: async () => [change("project")],
    });
    const bad = fakeAdapter({
      capabilities: { ...fakeAdapter().capabilities, "neutral/badge": "supported" },
      read: async () => ({}),
      write: async () => [change("project")],
    });
    const plans = await Promise.all([
      prepareCoreAdapter(good, config, first, { registry }),
      prepareCoreAdapter(bad, config, second, { registry }),
    ]);
    const results = await executePrepared(plans);
    expect(results.map(result => result.status)).toEqual(["rolled-back", "rolled-back"]);
    expect(fs.readdirSync(first)).toEqual([]);
    expect(fs.readdirSync(second)).toEqual([]);
  });

  it("keeps a converged check successful when native confirmation is unavailable", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    let confirmCalls = 0;
    const adapter = fakeAdapter({
      async confirm() {
        confirmCalls += 1;
        return { target: "fake", status: "unconfirmed" };
      },
    });

    const exitCode = await runCoreAdapter(adapter, {} as MergedConfig, projectRoot, {
      check: true,
    });

    expect(exitCode).toBe(0);
    expect(confirmCalls).toBe(1);
  });

  it.each([false, true])("fails a converged check when native confirmation fails (dryRun=%s)", async dryRun => {
    const artifactRoot = tempRoot("jue-project-root-");
    const errors: string[] = [];
    vi.spyOn(logger, "error").mockImplementation((message) => {
      errors.push(stripVTControlCharacters(String(message)));
    });
    const adapter = fakeAdapter({
      async confirm() {
        return { target: "fake", status: "failed", evidence: "invalid native state" };
      },
    });

    const exitCode = await runCoreAdapter(adapter, {} as MergedConfig, artifactRoot, {
      check: true, dryRun,
    });

    expect(exitCode).toBe(1);
    expect(errors.some((line) => line.includes("invalid native state"))).toBe(true);
  });

  it("prints unconfirmed evidence without failing and keeps confirmed output concise", async () => {
    const artifactRoot = tempRoot("jue-project-root-");
    const warnings: string[] = [];
    const successes: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });
    vi.spyOn(logger, "success").mockImplementation((message) => {
      successes.push(stripVTControlCharacters(String(message)));
    });

    const unconfirmedAdapter = fakeAdapter({
      async confirm() {
        return {
          target: "fake",
          status: "unconfirmed",
          evidence: "cli binary is unavailable on PATH",
        };
      },
    });
    const exitUnconfirmed = await runCoreAdapter(unconfirmedAdapter, {} as MergedConfig, artifactRoot, {
      check: true,
    });
    expect(exitUnconfirmed).toBe(0);
    expect(warnings.some((line) => line.includes("cli binary is unavailable on PATH"))).toBe(true);

    const confirmedAdapter = fakeAdapter({
      async confirm() {
        return {
          target: "fake",
          status: "confirmed",
          evidence: "verbose internal confirmation detail",
        };
      },
    });
    const exitConfirmed = await runCoreAdapter(confirmedAdapter, {} as MergedConfig, artifactRoot, {
      check: true,
    });
    expect(exitConfirmed).toBe(0);
    expect(successes.some((line) => line.includes("verbose internal confirmation detail"))).toBe(false);
  });

  it("redacts secrets and truncates overly long confirmation evidence before logging", async () => {
    const artifactRoot = tempRoot("jue-project-root-");
    const errors: string[] = [];
    vi.spyOn(logger, "error").mockImplementation((message) => {
      errors.push(stripVTControlCharacters(String(message)));
    });
    const longPadding = "x".repeat(400);
    const adapter = fakeAdapter({
      async confirm() {
        return {
          target: "fake",
          status: "failed",
          evidence:
            `Authorization: Bearer super-secret-bearer ` +
            `API_KEY=plain-secret-val ` +
            `token=sk-live-test-fixture45678 ` +
            `SAFE=\${API_KEY} ` +
            `https://alice:hunter2@example.com/hook?api_key=rawq ` +
            longPadding,
        };
      },
    });

    const exitCode = await runCoreAdapter(adapter, {} as MergedConfig, artifactRoot, {
      check: true,
    });

    expect(exitCode).toBe(1);
    const evidenceLine = errors.find((line) => line.trimStart().startsWith("Authorization:"));
    expect(evidenceLine).toBeDefined();
    expect(evidenceLine).not.toContain("super-secret-bearer");
    expect(evidenceLine).not.toContain("plain-secret-val");
    expect(evidenceLine).not.toContain("sk-live-test-fixture45678");
    expect(evidenceLine).not.toContain("hunter2");
    expect(evidenceLine).not.toContain("rawq");
    expect(evidenceLine).toContain("[REDACTED]");
    expect(evidenceLine).toContain("${API_KEY}");
    expect(evidenceLine!.trim().length).toBeLessThanOrEqual(300);
    expect(evidenceLine!.trim().endsWith("...")).toBe(true);
  });

  it("rejects literal MCP credentials at the Canonical boundary before invoking adapter.write", async () => {
    const projectRoot = tempRoot("jue-project-root-");
    let writeCalled = false;
    const adapter = fakeAdapter({
      async write() {
        writeCalled = true;
        return [change("project")];
      },
    });
    const config = {
      mcp: {
        servers: {
          leaked: {
            command: "node",
            env: { API_KEY: "sk-live-test-fixture" },
          },
        },
      },
    } as unknown as MergedConfig;

    await expect(runCoreAdapter(adapter, config, projectRoot, {})).rejects.toThrow(
      "must reference a runtime environment variable",
    );
    expect(writeCalled).toBe(false);
    expect(fs.readdirSync(projectRoot)).toEqual([]);
  });

  it.each([
    { label: "apply", options: {} },
    { label: "dry-run", options: { dryRun: true } },
    { label: "check", options: { check: true } },
  ])(
    "emits structured degradation warnings before write in $label mode",
    async ({ options }) => {
      const projectRoot = tempRoot("jue-capability-warn-");
      const events: string[] = [];
      vi.spyOn(logger, "warn").mockImplementation((message) => {
        events.push(`warn:${stripVTControlCharacters(String(message))}`);
      });

      const adapter = fakeAdapter({
        id: "codex-like",
        capabilities: {
          rules: "degraded",
          commands: "degraded",
          skills: "supported",
          agents: "unsupported",
          hooks: "degraded",
          mcp: "degraded",
        },
        async write() {
          events.push("write-called");
          return [];
        },
        async confirm() {
          return { target: "codex-like", status: "unconfirmed" };
        },
      });

      const config = {
        rules: { style: { content: "Return the scoped rule marker." } },
        commands: {
          review: { prompt: "Command fixture A." },
          lint: { prompt: "Command fixture B." },
        },
        skills: { debug: { prompt: "Skill fixture." } },
        agents: {},
        hooks: {},
        mcp: {
          servers: {
            fs: { command: "npx", args: ["-y", "mcp-fs"] },
          },
        },
      } as unknown as MergedConfig;

      await runCoreAdapter(adapter, config, projectRoot, options);

      const writeIdx = events.indexOf("write-called");
      expect(writeIdx).toBeGreaterThan(0);

      const preWriteWarnings = events.slice(0, writeIdx).filter((e) => e.startsWith("warn:"));
      expect(preWriteWarnings).toHaveLength(3);
      expect(preWriteWarnings[0]).toContain("target=codex-like");
      expect(preWriteWarnings[0]).toContain("capability=rules");
      expect(preWriteWarnings[0]).toContain("level=degraded");

      expect(preWriteWarnings[1]).toContain("target=codex-like");
      expect(preWriteWarnings[1]).toContain("capability=commands");
      expect(preWriteWarnings[1]).toContain("level=degraded");

      expect(preWriteWarnings[2]).toContain("target=codex-like");
      expect(preWriteWarnings[2]).toContain("capability=mcp");
      expect(preWriteWarnings[2]).toContain("level=degraded");

      // Supported (skills) and empty (agents, hooks) must NOT emit warnings.
      expect(preWriteWarnings.some((line) => line.includes("capability=skills"))).toBe(false);
      expect(preWriteWarnings.some((line) => line.includes("capability=agents"))).toBe(false);
      expect(preWriteWarnings.some((line) => line.includes("capability=hooks"))).toBe(false);
    },
  );

  it("returns structured degraded warnings while allowing partial conversion", async () => {
    const projectRoot = tempRoot("jue-capability-result-");
    const write = vi.fn(async () => []);
    const adapter = fakeAdapter({
      id: "degraded-like",
      capabilities: {
        rules: "degraded",
        commands: "supported",
        skills: "supported",
        agents: "supported",
        hooks: "supported",
        mcp: "supported",
      },
      write,
    });

    const prepared = await prepareCoreAdapter(
      adapter,
      { rules: { style: { content: "Partially converted rule" } } } as unknown as MergedConfig,
      projectRoot,
      { dryRun: true },
    );

    expect(prepared.capabilityWarnings).toEqual([{
      target: "degraded-like",
      capability: "rules",
      level: "degraded",
      count: 1,
    }]);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: "apply", options: {} },
    { label: "dry-run", options: { dryRun: true } },
    { label: "check", options: { check: true } },
  ])("blocks unsupported capabilities before write in $label mode", async ({ options }) => {
    const projectRoot = tempRoot("jue-capability-block-");
    const write = vi.fn(async () => []);
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const adapter = fakeAdapter({
      id: "hermes-like",
      capabilities: {
        rules: "unsupported",
        commands: "degraded",
        skills: "supported",
        agents: "degraded",
        hooks: "unsupported",
        mcp: "supported",
      },
      write,
    });
    const config = {
      rules: { style: { content: "Return the scoped rule marker." } },
    } as unknown as MergedConfig;

    await expect(runCoreAdapter(adapter, config, projectRoot, options)).rejects.toMatchObject({
      exitCode: 2,
    });
    expect(write).not.toHaveBeenCalled();
    expect(fs.readdirSync(projectRoot)).toEqual([]);
  });

  it("collectCapabilityWarnings ignores empty mcp.servers and respects zh language output", async () => {
    const adapter = fakeAdapter({
      id: "hermes-like",
      capabilities: {
        rules: "unsupported",
        commands: "degraded",
        skills: "supported",
        agents: "degraded",
        hooks: "unsupported",
        mcp: "unsupported",
      },
    });

    expect(
      collectCapabilityWarnings(adapter, { mcp: { servers: {} }, rules: {} }),
    ).toEqual([]);

    const projectRoot = tempRoot("jue-capability-warn-zh-");
    const warnings: string[] = [];
    vi.spyOn(logger, "warn").mockImplementation((message) => {
      warnings.push(stripVTControlCharacters(String(message)));
    });

    await initI18n("zh");
    try {
      await runCoreAdapter(
        adapter,
        { commands: { review: { prompt: "Review body" } } } as unknown as MergedConfig,
        projectRoot,
        { dryRun: true },
      );
      expect(
        warnings.some(
          (line) =>
            line.includes("target=hermes-like") &&
            line.includes("capability=commands") &&
            line.includes("level=degraded") &&
            line.includes("降级"),
        ),
      ).toBe(true);
    } finally {
      await initI18n("en");
    }
  });
});
