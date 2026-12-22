import { execFileSync } from "node:child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import antigravityExtension from "ai-jue-adapter-antigravity";
import workbuddyExtension from "ai-jue-adapter-workbuddy";
import claudeExtension from "ai-jue-adapter-claude";
import codexExtension from "ai-jue-adapter-codex";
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
  it.each([
    { adapter: antigravityExtension.adapters[0], artifactKind: "plugin" },
    { adapter: codexExtension.adapters[0], artifactKind: "plugin" },
    { adapter: claudeExtension.adapters[0], artifactKind: "plugin" },
    { adapter: openclawExtension.adapters[0], artifactKind: "compatible-bundle" },
    { adapter: hermesExtension.adapters[0], artifactKind: "skill-plugin" },
    { adapter: workbuddyExtension.adapters[0], artifactKind: "plugin" },
  ] as const)("keeps $adapter.id user skills separate from a plugin in the same home", async ({ adapter, artifactKind }) => {
    const artifactRoot = tempHome();
    const user = { scope: "user", artifactRoot } as const;
    const skill = {
      name: "demo", description: "Layout probe", content: "User skill",
      references: { "nested/guide.md": "User guide\n" },
      scripts: { "nested/example.js": "// User script\n" },
      assets: { "nested/sample.bin": { encoding: "base64", content: "AP+A" } },
    } as const;
    const input = { skills: { demo: skill } };
    const pluginManifest = { name: "fixture", version: "0.1.0" };
    // Use the real Hermes initializer and flat plugin skills as a competing layout.
    applyChangesOrThrow(artifactRoot, await hermesExtension.adapters[0].write({
      skills: { demo: { ...skill, content: "Plugin skill\n" } },
    }, { scope: "project", artifactRoot, artifactKind: "skill-plugin", pluginManifest }));
    for (const dir of ["", ".codex-plugin", ".claude-plugin"]) {
      fs.mkdirSync(path.join(artifactRoot, dir), { recursive: true });
      fs.writeFileSync(path.join(artifactRoot, dir, "plugin.json"), JSON.stringify(pluginManifest));
    }
    const changes = await adapter.write(input, user);
    expect(changes.every(change => change.scope === "user")).toBe(true);
    applyChangesOrThrow(artifactRoot, changes);
    expect((await adapter.read(user)).skills?.demo).toMatchObject(skill);
    expect(await adapter.write(input, user)).toEqual([]);
    expect(fs.readFileSync(path.join(artifactRoot, "skills/demo/SKILL.md"), "utf8")).toContain("Plugin skill");

    const artifactWriter = vi.fn(async () => []);
    const invalid = { ...user, artifactKind, pluginManifest, artifactWriter };
    await expect(adapter.read(invalid)).rejects.toThrow();
    await expect(adapter.write(input, invalid)).rejects.toThrow();
    expect(artifactWriter).not.toHaveBeenCalled();
    if (adapter.metadata?.artifacts.some(a => a.id === artifactKind)) {
      await expect(adapter.confirm([], invalid)).rejects.toThrow(/User scope/);
    }
  });

  it.each(["project", "user"])("protects Antigravity %s skills omitted from a later apply", scope => {
    const home = tempHome();
    const project = tempHome();
    const cli = path.resolve(__dirname, "../dist/cli.js");
    const env = {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
      HOME: home, USERPROFILE: home, AI_JUE_DISABLE_AUTO_INSTALL: "1",
    };
    execFileSync("git", ["init", "-q"], { cwd: project, env });
    const configure = (name?: string, attachments = true) => {
      const demo = { ...canonical().skills?.demo, name, description: "Demo skill" };
      const config = {
        extensions: [path.resolve(__dirname, "../../ai-jue-adapter-antigravity")],
        skills: name ? { [name]: { ...demo, references: attachments ? demo.references : undefined } } : {},
      };
      fs.writeFileSync(path.join(project, "jue.config.js"), "module.exports = " + JSON.stringify(config));
    };
    configure("demo");
    const apply = (...flags: string[]) => execFileSync(process.execPath, [
      cli, "apply", "--adapter", "antigravity", "--scope", scope, ...flags,
    ], { cwd: project, env, stdio: "pipe", timeout: 15000 });
    const projectRoot = path.join(project, ".agents/skills");
    const userRoot = path.join(home, ".gemini/config/skills");
    const root = scope === "project" ? projectRoot : userRoot;
    const other = scope === "project" ? userRoot : projectRoot;
    const skill = path.join(root, "demo");
    const original = path.join(root, "personal", "SKILL.md");
    fs.mkdirSync(path.dirname(original), { recursive: true });
    fs.writeFileSync(original, "---\nname: personal\ndescription: Personal skill\n---\nKeep me");
    apply("--dry-run");
    expect(fs.existsSync(skill)).toBe(false);
    apply();
    expect(fs.readFileSync(path.join(skill, "SKILL.md"), "utf8")).toContain("Demo skill body");
    expect(fs.readFileSync(path.join(skill, "references/guide.md"), "utf8")).toBe("Nested guide\n");
    apply("--check");
    expect(fs.existsSync(path.join(other, "demo"))).toBe(false);

    const before = fs.readFileSync(path.join(skill, "SKILL.md"));
    configure("demo", false);
    expect(() => apply()).toThrow(/complete attachment list/);
    configure("renamed");
    apply();
    configure();
    apply();
    expect(fs.readFileSync(path.join(skill, "SKILL.md"))).toEqual(before);
    expect(fs.readFileSync(path.join(skill, "references/guide.md"), "utf8")).toBe("Nested guide\n");
    expect(fs.readFileSync(path.join(root, "renamed/SKILL.md"), "utf8")).toContain("Demo skill body");
    expect(fs.readFileSync(original, "utf8")).toContain("Keep me");
  }, 50000);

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
