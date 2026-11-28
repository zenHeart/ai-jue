import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

describe("cursor MCP write-side credential interception", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-cursor-mcp-sec-${suffix}-`));
    roots.push(root);
    return root;
  }

  it("rejects literal env, header, and args credentials before writing .cursor/mcp.json", async () => {
    const root = tempRoot("project");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leakedEnv: { command: "node", env: { API_KEY: "sk-live-cursor-secret" } },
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
              leakedHeader: {
                command: "node",
                headers: { Authorization: "Bearer sk-live-cursor-header" },
              },
            },
          },
        },
        { artifactRoot: root, artifactKind: "project", scope: "project" },
      ),
    ).rejects.toThrow("header Authorization contains a literal credential");

    await expect(
      write(
        {
          mcp: {
            servers: {
              leakedArg: {
                command: "node",
                args: ["--api-key", "sk-live-cursor-arg"],
              },
            },
          },
        },
        { artifactRoot: root, artifactKind: "project", scope: "project" },
      ),
    ).rejects.toThrow("args[1] contains a literal credential");

    expect(fs.existsSync(path.join(root, ".cursor", "mcp.json"))).toBe(false);
  });

  it("allows placeholder references in env, headers, and args", async () => {
    const root = tempRoot("safe");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          safe: {
            command: "node",
            args: ["server.js", "--api-key=${API_KEY}"],
            env: { API_KEY: "${API_KEY}" },
            headers: { Authorization: "Bearer ${API_TOKEN}" },
          },
        },
      },
    };

    const changes = await write(canonical, {
      artifactRoot: root,
      artifactKind: "project",
      scope: "project",
    });
    applyChangesOrThrow(root, changes);

    const written = JSON.parse(fs.readFileSync(path.join(root, ".cursor", "mcp.json"), "utf8"));
    expect(written.mcpServers.safe.env.API_KEY).toBe("${API_KEY}");
    expect(written.mcpServers.safe.headers.Authorization).toBe("Bearer ${API_TOKEN}");
  });
});
