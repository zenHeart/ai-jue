import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

describe("claude MCP write-side credential interception", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-claude-mcp-sec-${suffix}-`));
    roots.push(root);
    return root;
  }

  it("rejects literal env credentials before writing .mcp.json", async () => {
    const root = tempRoot("project-env");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          leaked: {
            command: "node",
            args: ["server.js"],
            env: { API_KEY: "sk-live-claude-secret" },
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: root, artifactKind: "project", scope: "project" }),
    ).rejects.toThrow("must reference a runtime environment variable");
    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
  });

  it("rejects literal header credentials before writing .mcp.json", async () => {
    const root = tempRoot("project-headers");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          remote: {
            command: "npx",
            args: ["-y", "mcp-remote", "https://mcp.example.com"],
            headers: { Authorization: "Bearer sk-live-header-secret" },
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: root, artifactKind: "project", scope: "project" }),
    ).rejects.toThrow("header Authorization contains a literal credential");
    expect(fs.existsSync(path.join(root, ".mcp.json"))).toBe(false);
  });

  it("rejects literal args credentials and leaves existing .mcp.json untouched", async () => {
    const root = tempRoot("project-args");
    const mcpPath = path.join(root, ".mcp.json");
    const original = JSON.stringify({ mcpServers: { existing: { command: "node" } } }, null, 2);
    fs.writeFileSync(mcpPath, original);

    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          remote: {
            command: "npx",
            args: ["-y", "mcp-remote", "https://mcp.example.com", "--header", "X-API-Key: literal-key"],
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: root, artifactKind: "project", scope: "project" }),
    ).rejects.toThrow("contains a literal credential");
    expect(fs.readFileSync(mcpPath, "utf8")).toBe(original);
  });

  it("rejects literal credentials in user scope before writing .claude.json", async () => {
    const home = tempRoot("user-env");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          leaked: {
            command: "node",
            scope: "user",
            env: { API_KEY: "sk-live-user-secret" },
          },
        },
      },
    };

    await expect(
      write(canonical, { artifactRoot: home, artifactKind: "project", scope: "user" }),
    ).rejects.toThrow("must reference a runtime environment variable");
    expect(fs.existsSync(path.join(home, ".claude.json"))).toBe(false);
  });

  it("allows placeholder references in env, headers, and args", async () => {
    const root = tempRoot("safe");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          safe: {
            command: "npx",
            args: ["-y", "mcp-remote", "https://mcp.example.com", "--header", "Authorization: Bearer ${API_TOKEN}"],
            env: { API_KEY: "${API_KEY}", CFG: "${user_config.CFG}" },
            headers: { Authorization: "Bearer ${API_TOKEN}", "X-API-Key": "${user_config.API_KEY}" },
          },
        },
      },
    };

    const changes = await write(canonical, { artifactRoot: root, artifactKind: "project", scope: "project" });
    applyChangesOrThrow(root, changes);

    const written = JSON.parse(fs.readFileSync(path.join(root, ".mcp.json"), "utf8"));
    expect(written.mcpServers.safe.env.API_KEY).toBe("${API_KEY}");
    expect(written.mcpServers.safe.headers.Authorization).toBe("Bearer ${API_TOKEN}");
  });
});
