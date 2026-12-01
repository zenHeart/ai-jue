import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

describe("codex MCP write-side credential interception", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-codex-mcp-sec-${suffix}-`));
    roots.push(root);
    return root;
  }

  it("rejects literal env credentials in plugin mode before writing .mcp.json", async () => {
    const root = tempRoot("plugin-env");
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
      write(canonical, { artifactRoot: root, artifactKind: "plugin", scope: "project" }),
    ).rejects.toThrow("must reference a runtime environment variable");
    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
  });

  it("rejects literal header credentials in plugin mode before writing .mcp.json", async () => {
    const root = tempRoot("plugin-headers");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          remote: {
            command: "node",
            headers: { Authorization: "Bearer sk-live-test-fixture" },
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: root, artifactKind: "plugin", scope: "project" }),
    ).rejects.toThrow("header Authorization contains a literal credential");
    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
  });

  it("rejects literal env, header, and args credentials in project mode (no JSON.stringify bypass)", async () => {
    const root = tempRoot("project-bypass");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leakedEnv: { command: "node", env: { API_KEY: "sk-live-test-fixture" } },
            },
          },
        },
        { artifactRoot: root, artifactKind: "project", scope: "project" },
      ),
    ).rejects.toThrow("must reference a runtime environment variable");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leakedHeader: { command: "node", headers: { "X-API-Key": "plain-test-fixture" } },
            },
          },
        },
        { artifactRoot: root, artifactKind: "project", scope: "project" },
      ),
    ).rejects.toThrow("header X-API-Key contains a literal credential");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leakedArg: { command: "node", args: ["--api-key=plain-codex-arg"] },
            },
          },
        },
        { artifactRoot: root, artifactKind: "project", scope: "project" },
      ),
    ).rejects.toThrow("args[0] contains a literal credential");

    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
    expect(fs.existsSync(path.join(root, ".codex", "config.toml"))).toBe(false);
  });

  it("allows placeholder references in plugin mode", async () => {
    const root = tempRoot("plugin-safe");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          safe: {
            command: "node",
            args: ["server.js", "--api-key", "${API_KEY}"],
            env: { API_KEY: "${API_KEY}" },
            headers: { Authorization: "Bearer ${API_TOKEN}" },
          },
        },
      },
    };

    const changes = await write(canonical, {
      artifactRoot: root,
      artifactKind: "plugin",
      scope: "project",
    });
    applyChangesOrThrow(root, changes);

    const written = JSON.parse(fs.readFileSync(path.join(root, ".mcp.json"), "utf8"));
    expect(written.mcpServers.safe.env.API_KEY).toBe("${API_KEY}");
    expect(written.mcpServers.safe.headers.Authorization).toBe("Bearer ${API_TOKEN}");
  });
});
