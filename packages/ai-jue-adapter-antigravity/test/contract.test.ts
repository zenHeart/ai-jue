import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { defineAdapterContractSuite } from "ai-jue-core/testkit";
import type { CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

const FIXTURES_ROOT = path.join(__dirname, "..", "fixtures");

const SYNTHETIC_CANONICAL: CanonicalDocument = {
  context: { global: "Antigravity project context." },
  rules: {
    style: {
      trigger: "always_on",
      alwaysApply: true,
      description: "Identify the project rule.",
      content: "Return jue-project-rule.",
      prompt: "Return jue-project-rule.",
    },
  },
  skills: {
    review: {
      name: "review",
      description: "Project skill fixture.",
      content: "Return jue-project-marker.",
      prompt: "Return jue-project-marker.",
    },
  },
  agents: {
    reviewer: {
      description: "Checks the project skill.",
      content: "Report the marker from the project review skill.",
      prompt: "Report the marker from the project review skill.",
    },
  },
  hooks: {
    SessionStart: {
      type: "command",
      script: "node verify-session.mjs",
    },
  },
  mcp: {
    servers: {
      docs: {
        command: "node",
        args: ["server.mjs"],
        env: { TOKEN: "${AGY_TEST_TOKEN}" },
      },
    },
  },
};

defineAdapterContractSuite({
  testApi: { describe, expect, it },
  adapter: { target: "antigravity", read, write },
  syntheticCanonical: SYNTHETIC_CANONICAL,
  unmanagedFieldCases: [
    {
      name: "AGENTS.md user prose",
      relativePath: "AGENTS.md",
      seedContent: "User-authored guidance.\n",
      assertPreserved: (finalContent) => expect(finalContent).toContain("User-authored guidance."),
    },
  ],
  nativeFixtures: [
    {
      name: "project",
      root: path.join(FIXTURES_ROOT, "project"),
    },
  ],
});

describe("antigravity plugin artifact", () => {
  it("projects MCP transports through url and command without changing the source or other servers", async () => {
    const root = fs.mkdtempSync(path.join(__dirname, "transport-"));
    try {
      const file = path.join(root, "mcp_config.json");
      const keep = { command: "existing" };
      fs.writeFileSync(file, JSON.stringify({ mcpServers: { keep } }));
      const web = { url: "https://handbook.example.invalid/mcp" };
      const local = { command: "node", args: ["sample.js"] };
      const servers = { web: { ...web, type: "http" }, local: { ...local, type: "stdio" } };
      const context = {
        artifactRoot: root, scope: "project" as const, artifactKind: "plugin",
        pluginManifest: { name: "team", version: "0.1.0" },
      };
      applyChangesOrThrow(root, await write({ mcp: { servers } }, context));
      expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({ mcpServers: { keep, web, local } });
      expect((await read(context)).mcp?.servers).toEqual({ keep, web, local });
      expect(servers.web.type).toBe("http");
      expect(servers.local.type).toBe("stdio");
      expect(await write({ mcp: { servers } }, context)).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    ["project", ".agents", { command: "node" }, { url: "https://example.invalid" }],
    ["user", ".gemini/config", { url: "https://example.invalid" }, { command: "node" }],
    ["project", ".agents", {}, { command: "node", url: "https://example.invalid" }],
    ["plugin", ".", { args: [] }, { url: "https://example.invalid" }],
    ["plugin", ".", { env: {} }, { url: "https://example.invalid" }],
    ["plugin", ".", { url: "https://example.invalid", command: "node" }, { command: "node" }],
  ] as const)("stops before planning mixed MCP transports in %s (%j, %j)", async (kind, dir, prior, incoming) => {
    const root = fs.mkdtempSync(path.join(__dirname, "mixed-"));
    try {
      const file = path.join(root, dir, "mcp_config.json");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const original = JSON.stringify({ mcpServers: { handbook: prior } }, null, 2);
      fs.writeFileSync(file, original);
      await expect(write({ mcp: { servers: { handbook: incoming } } }, {
        artifactRoot: root, scope: kind === "user" ? "user" : "project",
        artifactKind: kind === "plugin" ? "plugin" : "project",
        pluginManifest: { name: "team" },
      })).rejects.toThrow(/handbook.*url.*command/);
      expect(fs.readFileSync(file, "utf8")).toBe(original);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("keeps unselected entries out of the transport check, including on a second apply", async () => {
    const root = fs.mkdtempSync(path.join(__dirname, "unselected-"));
    try {
      const file = path.join(root, ".agents/mcp_config.json");
      const keep = { url: "https://existing.invalid", args: [] };
      fs.mkdirSync(path.dirname(file));
      fs.writeFileSync(file, JSON.stringify({ mcpServers: { keep } }));
      const web = { url: "https://handbook.example.invalid/mcp", headers: { "X-Demo": "marker" } };
      const config = { mcp: { servers: { web } } };
      const context = { artifactRoot: root, scope: "project" as const };
      applyChangesOrThrow(root, await write(config, context));
      expect(JSON.parse(fs.readFileSync(file, "utf8")).mcpServers).toEqual({ keep, web });
      expect(await write(config, context)).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("writes and reads a plugin with its manifest", async () => {
    const root = path.join(FIXTURES_ROOT, "plugin");
    const canonical = await read({ artifactRoot: root, scope: "project", artifactKind: "plugin" });
    const output = path.join(__dirname, ".tmp-plugin");
    fs.rmSync(output, { recursive: true, force: true });
    fs.mkdirSync(output, { recursive: true });
    applyChangesOrThrow(
      output,
      await write(canonical, {
        artifactRoot: output,
        scope: "project",
        artifactKind: "plugin",
        pluginManifest: { name: "jue-antigravity-test", version: "0.1.0" },
      }),
    );
    const roundTripped = await read({ artifactRoot: output, scope: "project", artifactKind: "plugin" });
    fs.rmSync(output, { recursive: true, force: true });
    expect(roundTripped).toEqual(canonical);
    expect(roundTripped.rules?.style?.content).toBe("Return jue-plugin-rule.");
    expect(roundTripped.skills?.review?.content).toContain("jue-plugin-marker");
  });

  it("rejects literal MCP credentials", async () => {
    const root = fs.mkdtempSync(path.join(__dirname, "literal-secret-"));
    try {
      fs.mkdirSync(path.join(root, ".agents"), { recursive: true });
      const literalValue = ["not-a", "real-secret"].join("-");
      fs.writeFileSync(
        path.join(root, ".agents", "mcp_config.json"),
        JSON.stringify({ mcpServers: { unsafe: { command: "node", env: { TOKEN: literalValue } } } }),
      );
      await expect(read({ artifactRoot: root, scope: "project" })).rejects.toThrow(
        "must reference a runtime environment variable",
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("antigravity user scope", () => {
  it("writes user components below .gemini and context beside config", async () => {
    const root = fs.mkdtempSync(path.join(__dirname, "user-root-"));
    try {
      applyChangesOrThrow(root, await write(SYNTHETIC_CANONICAL, { artifactRoot: root, scope: "user" }));
      expect(fs.existsSync(path.join(root, ".gemini", "AGENTS.md"))).toBe(true);
      expect(fs.existsSync(path.join(root, ".gemini", "config", "skills", "review", "SKILL.md"))).toBe(true);
      const received = await read({ artifactRoot: root, scope: "user" });
      expect(received).toEqual(SYNTHETIC_CANONICAL);
      expect(received.skills?.review?.content).toContain("jue-project-marker");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
