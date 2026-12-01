import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, assertNoLiteralCredentials, mergedJsonFile, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

const testBundleWriter = async (canonical: CanonicalDocument, context: { artifactRoot: string; scope: "project" | "user" }) => {
  if (!canonical.mcp) return [];
  for (const [name, server] of Object.entries(canonical.mcp.servers ?? {})) {
    assertNoLiteralCredentials(server, `test MCP server "${name}"`);
  }
  return mergedJsonFile<Record<string, unknown>>({
    filePath: (root) => path.join(root, ".mcp.json"),
    key: "mcpServers",
    toCanonical: (value) => value as Record<string, unknown>,
    toNative: (value) => value,
  }).write(context.artifactRoot, canonical.mcp.servers ?? {}, "test", context.scope);
};

describe("openclaw MCP write-side credential interception", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-openclaw-mcp-sec-${suffix}-`));
    roots.push(root);
    return root;
  }

  it("rejects literal env credentials in workspace mode (no JSON.stringify bypass)", async () => {
    const root = tempRoot("workspace-env");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          leaked: {
            command: "node",
            args: ["server.js"],
            env: { API_KEY: "sk-live-test-fixture" },
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: root, artifactKind: "workspace", scope: "project" }),
    ).rejects.toThrow("must reference a runtime environment variable");
    expect(fs.existsSync(path.join(root, "openclaw.json"))).toBe(false);
  });

  it("rejects literal header and args credentials in workspace mode", async () => {
    const root = tempRoot("workspace-headers-args");

    await expect(
      write(
        {
          mcp: {
            servers: {
              remote: {
                command: "node",
                headers: { Authorization: "Bearer sk-live-test-fixture" },
              },
            },
          },
        },
        { artifactRoot: root, artifactKind: "workspace", scope: "project" },
      ),
    ).rejects.toThrow("header Authorization contains a literal credential");

    await expect(
      write(
        {
          mcp: {
            servers: {
              remote: {
                command: "node",
                args: ["--token", "plain-openclaw-token"],
              },
            },
          },
        },
        { artifactRoot: root, artifactKind: "workspace", scope: "project" },
      ),
    ).rejects.toThrow("args[1] contains a literal credential");

    expect(fs.existsSync(path.join(root, "openclaw.json"))).toBe(false);
  });

  it("rejects literal env and header credentials in compatible-bundle mode before writing .mcp.json", async () => {
    const root = tempRoot("bundle");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leaked: { command: "node", env: { API_KEY: "sk-live-test-fixture" } },
            },
          },
        },
        { artifactRoot: root, artifactKind: "compatible-bundle", scope: "project", artifactWriter: testBundleWriter },
      ),
    ).rejects.toThrow("must reference a runtime environment variable");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leaked: {
                command: "node",
                headers: { "X-API-Key": "plain-test-fixture" },
              },
            },
          },
        },
        { artifactRoot: root, artifactKind: "compatible-bundle", scope: "project", artifactWriter: testBundleWriter },
      ),
    ).rejects.toThrow("header X-API-Key contains a literal credential");

    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
  });

  it("allows placeholder references in workspace and compatible-bundle modes", async () => {
    const workspaceRoot = tempRoot("workspace-safe");
    const bundleRoot = tempRoot("bundle-safe");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          safe: {
            command: "node",
            args: ["server.js", "--token=${API_TOKEN}"],
            env: { API_KEY: "${API_KEY}" },
            headers: { Authorization: "Bearer ${API_TOKEN}" },
          },
        },
      },
    };

    const workspaceChanges = await write(canonical, {
      artifactRoot: workspaceRoot,
      artifactKind: "workspace",
      scope: "project",
    });
    expect(workspaceChanges).toEqual([]);

    const bundleChanges = await write(canonical, {
      artifactRoot: bundleRoot,
      artifactKind: "compatible-bundle",
      scope: "project",
      pluginManifest: { name: "safe-bundle", version: "0.1.0" },
      artifactWriter: testBundleWriter,
    });
    applyChangesOrThrow(bundleRoot, bundleChanges);
    const written = JSON.parse(fs.readFileSync(path.join(bundleRoot, ".mcp.json"), "utf8"));
    expect(written.mcpServers.safe.env.API_KEY).toBe("${API_KEY}");
    expect(written.mcpServers.safe.headers.Authorization).toBe("Bearer ${API_TOKEN}");
  });
});
