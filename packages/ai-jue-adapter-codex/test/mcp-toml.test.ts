import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { read } from "../src/read";

describe("codex project MCP TOML reading", () => {
  const roots: string[] = [];

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-codex-mcp-toml-${suffix}-`));
    roots.push(root);
    return root;
  }

  afterEach(() => {
    for (const root of roots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("parses real TOML [mcp_servers.*] tables from .codex/config.toml", async () => {
    const root = tempRoot("valid");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex", "config.toml"),
      [
        'model = "gpt-5"',
        'approval_policy = "on-request"',
        "",
        "[mcp_servers.filesystem]",
        'command = "npx"',
        'args = ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"]',
        "",
        "[mcp_servers.filesystem.env]",
        'API_KEY = "${API_KEY}"',
        "",
        "[mcp_servers.docs]",
        'command = "node"',
        'args = ["docs-server.js"]',
        "disabled = false",
        "",
      ].join("\n"),
    );

    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(canonical.mcp).toEqual({
      servers: {
        filesystem: {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
          env: { API_KEY: "${API_KEY}" },
        },
        docs: {
          command: "node",
          args: ["docs-server.js"],
          disabled: false,
        },
      },
    });
  });

  it("rejects literal credentials inside real TOML [mcp_servers.*.env]", async () => {
    const root = tempRoot("secret");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex", "config.toml"),
      [
        "[mcp_servers.leaky]",
        'command = "node"',
        'args = ["server.js"]',
        "",
        "[mcp_servers.leaky.env]",
        'TOKEN = "sk-live-codex-toml-secret"',
        "",
      ].join("\n"),
    );

    await expect(read({ scope: "project", artifactRoot: root })).rejects.toThrow(
      "must reference a runtime environment variable",
    );
  });

  it("returns undefined mcp gracefully when .codex/config.toml contains corrupt TOML", async () => {
    const root = tempRoot("corrupt");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex", "config.toml"), "[mcp_servers.broken\ncommand = ");

    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(canonical.mcp).toBeUndefined();
  });

  it("returns undefined mcp when .codex/config.toml has no [mcp_servers] entries", async () => {
    const root = tempRoot("empty");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex", "config.toml"), 'model = "gpt-5"\n[mcp_servers]\n');

    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(canonical.mcp).toBeUndefined();
  });
});
