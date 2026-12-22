import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { hasCli } from "../../ai-jue-core/test/has-cli";

vi.mock("child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("child_process")>();
  const execFileSync = vi.fn(actual.execFileSync);
  return {
    ...actual,
    default: { ...actual, execFileSync },
    execFileSync,
  };
});

import { execFileSync, spawnSync } from "child_process";
import { confirm } from "../src/confirm";
import { write } from "../src/write";

const hasCodexCli = hasCli("codex");

describe("codex confirm()", () => {
  const roots: string[] = [];

  function tempDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    roots.push(dir);
    return dir;
  }

  afterEach(async () => {
    const actual = await vi.importActual<typeof import("child_process")>("child_process");
    vi.mocked(execFileSync).mockReset();
    vi.mocked(execFileSync).mockImplementation(actual.execFileSync as any);
    for (const root of roots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports unconfirmed for project-scope artifacts without invoking codex", async () => {
    const root = tempDir("jue-codex-confirm-project-");
    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "project" });
    expect(result).toEqual({ target: "codex", status: "unconfirmed" });
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("fails the native verification script when Codex is unavailable", () => {
    const root = tempDir("jue-codex-confirm-offline-");
    const script = path.resolve(__dirname, "../../../scripts/verify-codex-native.js");
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env: { HOME: root, USERPROFILE: root, CODEX_HOME: root, PATH: root, SystemRoot: process.env.SystemRoot },
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unconfirmed");
    expect(result.stderr).toContain("codex CLI is unavailable");
  });

  it("fails when .codex-plugin/plugin.json is missing", async () => {
    const root = tempDir("jue-codex-confirm-missing-");
    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.target).toBe("codex");
    expect(result.status).toBe("failed");
    expect(result.evidence).toContain("plugin.json");
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("fails (non-confirmed) when .codex-plugin/plugin.json contains corrupt JSON", async () => {
    const root = tempDir("jue-codex-confirm-corrupt-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex-plugin", "plugin.json"), "{ invalid json");

    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.target).toBe("codex");
    expect(result.status).toBe("failed");
    expect(result.evidence).toContain("invalid JSON");
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("fails when .codex-plugin/plugin.json is missing required name or version", async () => {
    const root = tempDir("jue-codex-confirm-fields-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "demo" }));

    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.target).toBe("codex");
    expect(result.status).toBe("failed");
    expect(result.evidence).toContain("version");
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("rejects a symlinked .codex-plugin/plugin.json escaping artifactRoot", async () => {
    const root = tempDir("jue-codex-confirm-link-");
    const outside = tempDir("jue-codex-confirm-outside-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(outside, "plugin.json"),
      JSON.stringify({ name: "escaped", version: "0.1.0", description: "outside" }),
    );
    fs.symlinkSync(path.join(outside, "plugin.json"), path.join(root, ".codex-plugin", "plugin.json"));

    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.status).toBe("failed");
    expect(result.evidence).toContain("contained regular");
    expect(vi.mocked(execFileSync)).not.toHaveBeenCalled();
  });

  it("stages and verifies the real plugin artifact with minimal env and cleans up all temp dirs", async () => {
    const root = tempDir("jue-codex-confirm-real-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex-plugin", "plugin.json"),
      JSON.stringify({
        name: "my-real-plugin",
        version: "1.2.3",
        description: "Real artifact description",
      }),
    );
    fs.mkdirSync(path.join(root, "skills", "demo"), { recursive: true });
    fs.writeFileSync(path.join(root, "skills", "demo", "SKILL.md"), "---\nname: demo\n---\nREAL_ARTIFACT_MARKER\n");

    const prevCanary = process.env.JUE_TEST_SECRET_CANARY;
    process.env.JUE_TEST_SECRET_CANARY = "sk-live-canary-should-not-pass-to-child";

    let seenMarketplaceRoot = "";
    let seenCodexHome = "";
    const calls: Array<{ file: string; args: readonly string[] }> = [];

    vi.mocked(execFileSync).mockImplementation(((file: string, args?: readonly string[], options?: any) => {
      const argList = args ?? [];
      calls.push({ file, args: argList });

      expect(file).toBe("codex");
      expect(options?.env).toBeDefined();
      expect(options.env.CODEX_HOME).toBeTruthy();
      expect(options.env.HOME).toBe(options.env.CODEX_HOME);
      expect(options.env.JUE_TEST_SECRET_CANARY).toBeUndefined();
      seenCodexHome = options.env.CODEX_HOME;

      if (argList[0] === "plugin" && argList[1] === "marketplace" && argList[2] === "add") {
        seenMarketplaceRoot = argList[3];
        const marketplaceJson = JSON.parse(
          fs.readFileSync(path.join(seenMarketplaceRoot, ".agents", "plugins", "marketplace.json"), "utf8"),
        );
        expect(marketplaceJson.plugins).toHaveLength(1);
        expect(marketplaceJson.plugins[0]).toMatchObject({
          name: "my-real-plugin",
          version: "1.2.3",
          description: "Real artifact description",
          source: { source: "local", path: "./plugin" },
        });
        // Verify the real artifact files were copied into the marketplace's ./plugin directory.
        const stagedManifest = JSON.parse(
          fs.readFileSync(path.join(seenMarketplaceRoot, "plugin", ".codex-plugin", "plugin.json"), "utf8"),
        );
        expect(stagedManifest.name).toBe("my-real-plugin");
        expect(
          fs.readFileSync(path.join(seenMarketplaceRoot, "plugin", "skills", "demo", "SKILL.md"), "utf8"),
        ).toContain("REAL_ARTIFACT_MARKER");
        return "Added marketplace";
      }

      if (argList[0] === "plugin" && argList[1] === "add") {
        expect(argList).toEqual(["plugin", "add", "my-real-plugin", "--marketplace", "jue-codex-confirm"]);
        return "Added plugin";
      }

      if (argList[0] === "plugin" && argList[1] === "list") {
        return JSON.stringify({
          installed: [
            {
              name: "my-real-plugin",
              marketplaceName: "jue-codex-confirm",
              version: "1.2.3",
              installed: true,
              enabled: true,
            },
          ],
        });
      }

      throw new Error(`unexpected codex invocation: ${argList.join(" ")}`);
    }) as any);

    try {
      const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
      expect(result.target).toBe("codex");
      expect(result.status).toBe("confirmed");
      expect(result.evidence).toContain("my-real-plugin@1.2.3");
      expect(calls).toHaveLength(3);
      // Both isolated temporary directories must be removed in finally.
      expect(seenCodexHome).toBeTruthy();
      expect(seenMarketplaceRoot).toBeTruthy();
      expect(fs.existsSync(seenCodexHome)).toBe(false);
      expect(fs.existsSync(seenMarketplaceRoot)).toBe(false);
    } finally {
      if (prevCanary === undefined) delete process.env.JUE_TEST_SECRET_CANARY;
      else process.env.JUE_TEST_SECRET_CANARY = prevCanary;
    }
  });

  it("reports unconfirmed on ENOENT when codex CLI is unavailable and cleans up temp dirs", async () => {
    const root = tempDir("jue-codex-confirm-enoent-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex-plugin", "plugin.json"),
      JSON.stringify({ name: "demo-plugin", version: "0.1.0", description: "demo" }),
    );

    let seenMarketplaceRoot = "";
    let seenCodexHome = "";
    vi.mocked(execFileSync).mockImplementation(((_file: string, args?: readonly string[], options?: any) => {
      seenMarketplaceRoot = args?.[3] ?? "";
      seenCodexHome = options?.env?.CODEX_HOME ?? "";
      const err = Object.assign(new Error("spawnSync codex ENOENT"), { code: "ENOENT" });
      throw err;
    }) as any);

    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.target).toBe("codex");
    expect(result.status).toBe("unconfirmed");
    expect(result.evidence).toContain("unavailable");
    expect(seenCodexHome).toBeTruthy();
    expect(seenMarketplaceRoot).toBeTruthy();
    expect(fs.existsSync(seenCodexHome)).toBe(false);
    expect(fs.existsSync(seenMarketplaceRoot)).toBe(false);
  });

  it("reports failed when codex plugin add rejects the real artifact and still cleans up temp dirs", async () => {
    const root = tempDir("jue-codex-confirm-reject-");
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex-plugin", "plugin.json"),
      JSON.stringify({ name: "bad-plugin", version: "0.1.0", description: "demo" }),
    );

    let seenMarketplaceRoot = "";
    let seenCodexHome = "";
    vi.mocked(execFileSync).mockImplementation(((_file: string, args?: readonly string[], options?: any) => {
      seenCodexHome = options?.env?.CODEX_HOME ?? seenCodexHome;
      if (args?.[1] === "marketplace") {
        seenMarketplaceRoot = args[3];
        return "Added marketplace";
      }
      const err = Object.assign(new Error("Error: failed to parse plugin bundle"), { status: 1 });
      throw err;
    }) as any);

    const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(result.target).toBe("codex");
    expect(result.status).toBe("failed");
    expect(result.evidence).toContain("failed to parse plugin bundle");
    expect(fs.existsSync(seenCodexHome)).toBe(false);
    expect(fs.existsSync(seenMarketplaceRoot)).toBe(false);
  });

  it.skipIf(!hasCodexCli)(
    "confirms a real generated Codex plugin through the live codex CLI",
    async () => {
      const root = tempDir("jue-codex-confirm-live-");
      const changes = await write(
        {
          skills: {
            demo: { name: "demo", description: "Demo skill", content: "Body", prompt: "Body" },
          },
        },
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "plugin",
          pluginManifest: {
            name: "jue-live-confirm-test",
            version: "0.2.0",
            description: "Live confirmation test plugin",
          },
        },
      );
      applyChangesOrThrow(root, changes);

      const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "plugin" });
      expect(result.target).toBe("codex");
      expect(result.status).toBe("confirmed");
      expect(result.evidence).toContain("jue-live-confirm-test@0.2.0");
    },
    30_000,
  );
});
