import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { parse } from "@iarna/toml";
import { write } from "../src/write";
import { read } from "../src/read";

describe("Codex MCP TOML mapping", () => {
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

  it("replaces only supplied user servers without mixing transports", async () => {
    const home = tempRoot("user");
    fs.mkdirSync(path.join(home, ".codex"));
    const file = path.join(home, ".codex/config.toml");
    fs.writeFileSync(file, [
      'model = "fixture"', '[mcp_servers.keep]', 'command = "existing"',
      '[mcp_servers.demo]', 'url = "https://example.org"',
    ].join("\n"));
    const doc = { mcp: { servers: { demo: { command: "node", args: ["server.js"] } } } };
    const ctx = { artifactRoot: home, artifactKind: "project", scope: "user" } as const;
    applyChangesOrThrow(home, await write(doc, ctx));
    expect(parse(fs.readFileSync(file, "utf8"))).toEqual({
      model: "fixture",
      mcp_servers: { keep: { command: "existing" }, ...doc.mcp.servers },
    });
    expect(await write(doc, ctx)).toEqual([]);
  });

  it("migrates paused user servers and round-trips explicit states without adding defaults", async () => {
    const home = tempRoot("states");
    const ctx = { artifactRoot: home, artifactKind: "project", scope: "user" } as const;
    const file = path.join(home, ".codex/config.toml");
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '[mcp_servers.paused]\ncommand = "fixture"\ndisabled = true\n');
    const paused = { command: "fixture", disabled: true };
    expect((await read(ctx)).mcp?.servers?.paused).toEqual(paused);
    const servers = {
      paused,
      active: { url: "https://example.org/mcp", disabled: false },
      implicit: { command: "implicit" },
      native: { command: "native", enabled: false },
      both: { command: "both", enabled: true, disabled: false },
    };
    applyChangesOrThrow(home, await write({ mcp: { servers } }, ctx));
    expect(parse(fs.readFileSync(file, "utf8")).mcp_servers).toEqual({
      paused: { command: "fixture", enabled: false },
      active: { url: "https://example.org/mcp", enabled: true },
      implicit: servers.implicit,
      native: servers.native,
      both: { command: "both", enabled: true },
    });
    const restored = await read(ctx);
    expect(restored.mcp?.servers).toEqual({
      ...servers,
      native: { command: "native", disabled: true },
      both: { command: "both", disabled: false },
    });
    expect(await write(restored, ctx)).toEqual([]);
  });

  it.each([
    { enabled: true, disabled: true },
    { enabled: false, disabled: false },
    { enabled: "false" },
  ])("rejects invalid Codex state %j before writing", async (state) => {
    const home = tempRoot("ambiguous");
    const ctx = { artifactRoot: home, scope: "user" } as const;
    const servers = { demo: { command: "fixture", ...state } };
    await expect(write({ mcp: { servers } }, ctx)).rejects.toThrow(/demo.*enabled.*disabled/);
    expect(fs.existsSync(path.join(home, ".codex/config.toml"))).toBe(false);
  });

  it("avoids reformatting equivalent user settings or dropping comments on a no-op", async () => {
    const home = tempRoot("unchanged");
    fs.mkdirSync(path.join(home, ".codex"));
    const file = path.join(home, ".codex/config.toml");
    fs.writeFileSync(file, '# note\n[mcp_servers.demo]\ncommand="node"\n');
    expect(await write(
      { mcp: { servers: { demo: { command: "node" } } } },
      { artifactRoot: home, artifactKind: "project", scope: "user" },
    )).toEqual([]);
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
        "enabled = true",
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
        'TOKEN = "sk-live-test-fixture"',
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

  it("prefers an explicit Artifact kind over contradictory layout markers", async () => {
    const root = tempRoot("explicit-kind");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex", "config.toml"),
      '[mcp_servers.project]\ncommand = "node"\nargs = ["project.js"]\n',
    );
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "mixed" }));
    fs.writeFileSync(
      path.join(root, ".mcp.json"),
      JSON.stringify({ mcpServers: { plugin: { command: "node", args: ["plugin.js"] } } }),
    );
    fs.writeFileSync(
      path.join(root, "AGENTS.md"),
      "<!-- AI-JUE:START -->\nProject-only context.\n<!-- AI-JUE:END -->\n",
    );

    const project = await read({ scope: "project", artifactRoot: root, artifactKind: "project" });
    expect(Object.keys(project.mcp?.servers ?? {})).toEqual(["project"]);
    expect(project.context?.global).toBe("Project-only context.");

    const plugin = await read({ scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(Object.keys(plugin.mcp?.servers ?? {})).toEqual(["plugin"]);
    expect(plugin.context).toBeUndefined();
  });

  it("rejects unsupported explicit Artifact kinds", async () => {
    const root = tempRoot("invalid-kind");
    await expect(read({ scope: "project", artifactRoot: root, artifactKind: "workspace" }))
      .rejects.toThrow('Unsupported read artifactKind "workspace"');
  });
});
