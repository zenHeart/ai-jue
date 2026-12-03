import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import claudeExtension from "ai-jue-adapter-claude";
import codexExtension from "ai-jue-adapter-codex";
import cursorExtension from "ai-jue-adapter-cursor";
import openclawExtension from "ai-jue-adapter-openclaw";
import hermesExtension from "ai-jue-adapter-hermes";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempHome(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-user-scope-"));
  roots.push(root);
  return root;
}

function canonical(): CanonicalDocument {
  return {
    context: { global: "Shared user context\n" },
    skills: {
      demo: {
        content: "Demo skill body\n",
        references: { "guide.md": "Nested guide\n" },
      },
    },
    mcp: {
      servers: {
        filesystem: {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-filesystem"],
          env: { TOKEN: "${TOKEN}" },
        },
      },
    },
  };
}

describe("user scope Adapter mappings", () => {
  it("keeps Claude user paths unchanged", async () => {
    const home = tempHome();
    const adapter = claudeExtension.adapters[0];
    const changes = await adapter.write(canonical(), { artifactRoot: home, scope: "user" });
    applyChangesOrThrow(home, changes);

    expect(fs.existsSync(path.join(home, ".claude/CLAUDE.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".claude/skills/demo/references/guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".claude.json"))).toBe(true);
  });

  it("writes and reads Codex user context, skills, and MCP", async () => {
    const home = tempHome();
    const adapter = codexExtension.adapters[0];
    const changes = await adapter.write(canonical(), { artifactRoot: home, scope: "user" });
    applyChangesOrThrow(home, changes);

    expect(fs.existsSync(path.join(home, ".codex/AGENTS.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".agents/skills/demo/references/guide.md"))).toBe(true);
    expect(fs.readFileSync(path.join(home, ".codex/config.toml"), "utf8")).toContain("[mcp_servers.filesystem]");

    const restored = await adapter.read({ artifactRoot: home, scope: "user" });
    expect(restored.context?.global).toContain("Shared user context");
    expect(restored.skills?.demo?.references).toEqual({ "guide.md": "Nested guide\n" });
    expect(restored.mcp?.servers?.filesystem?.env?.TOKEN).toBe("${TOKEN}");
  });

  it("accepts empty Codex-unsupported Canonical sections in user scope", async () => {
    const home = tempHome();
    const adapter = codexExtension.adapters[0];
    const changes = await adapter.write({
      ...canonical(),
      commands: {},
      agents: {},
      hooks: {},
    }, { artifactRoot: home, scope: "user" });

    expect(changes.find((change) => change.path === ".codex/AGENTS.md")?.scope).toBe("user");
    expect(changes.every((change) => change.scope === "user")).toBe(true);
  });

  it("rejects non-empty Codex-unsupported sections before producing user-scope changes", async () => {
    const home = tempHome();
    const adapter = codexExtension.adapters[0];

    await expect(adapter.write({
      ...canonical(),
      commands: { build: { prompt: "Build the project." } },
      agents: {},
      hooks: {},
    }, { artifactRoot: home, scope: "user" })).rejects.toThrow(/commands/);
    expect(fs.existsSync(path.join(home, ".codex"))).toBe(false);
    expect(fs.existsSync(path.join(home, ".agents"))).toBe(false);
  });

  it("writes and reads Cursor user skills and MCP while rejecting project-only rules", async () => {
    const home = tempHome();
    const adapter = cursorExtension.adapters[0];
    const { context: _context, ...cursorCanonical } = canonical();
    const changes = await adapter.write(cursorCanonical, { artifactRoot: home, scope: "user" });
    applyChangesOrThrow(home, changes);

    expect(fs.existsSync(path.join(home, ".cursor/skills/demo/references/guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".cursor/mcp.json"))).toBe(true);
    const restored = await adapter.read({ artifactRoot: home, scope: "user" });
    expect(restored.skills?.demo?.references).toEqual({ "guide.md": "Nested guide\n" });
    expect(restored.mcp?.servers?.filesystem?.command).toBe("npx");

    await expect(adapter.write({
      ...canonical(),
      rules: { style: { content: "Project only" } },
    }, { artifactRoot: home, scope: "user" })).rejects.toThrow(/rules/);
  });

  it("maps OpenClaw user assets into the default workspace", async () => {
    const home = tempHome();
    const adapter = openclawExtension.adapters[0];
    const changes = await adapter.write(canonical(), {
      artifactRoot: home,
      scope: "user",
      artifactKind: "workspace",
    });
    applyChangesOrThrow(home, changes);

    expect(fs.existsSync(path.join(home, ".openclaw/workspace/AGENTS.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".openclaw/workspace/skills/demo/references/guide.md"))).toBe(true);
    const restored = await adapter.read({ artifactRoot: home, scope: "user", artifactKind: "workspace" });
    expect(restored.context?.global).toContain("Shared user context");
    expect(restored.skills?.demo?.references).toEqual({ "guide.md": "Nested guide\n" });
  });

  it("maps Hermes user assets under .hermes", async () => {
    const home = tempHome();
    const adapter = hermesExtension.adapters[0];
    const changes = await adapter.write(canonical(), {
      artifactRoot: home,
      scope: "user",
      artifactKind: "workspace",
    });
    applyChangesOrThrow(home, changes);

    expect(fs.existsSync(path.join(home, ".hermes/memories/MEMORY.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".hermes/skills/general/demo/references/guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(home, ".hermes/config.yaml"))).toBe(true);
    const restored = await adapter.read({ artifactRoot: home, scope: "user", artifactKind: "workspace" });
    expect(restored.context?.global).toContain("Shared user context");
    expect(restored.skills?.demo?.references).toEqual({ "guide.md": "Nested guide\n" });
    expect(restored.mcp?.servers?.filesystem?.env?.TOKEN).toBe("${TOKEN}");
  });
});
