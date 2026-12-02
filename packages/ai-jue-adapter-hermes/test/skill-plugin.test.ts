import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";
import { detectArtifactKind } from "../src/capabilities/layout";

describe("hermes skill-plugin", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("writes plugin.yaml, __init__.py, and flat skills with sidecars", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-"));
    roots.push(root);
    const canonical: CanonicalDocument = {
      context: { global: "should not appear in skill-plugin" },
      skills: {
        "general/demo": {
          name: "demo",
          description: "Demo skill",
          content: "Do the demo.",
          prompt: "Do the demo.",
          references: { "notes.md": "Note body" },
        },
      },
      mcp: {
        servers: {
          filesystem: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem"] },
        },
      },
    };
    const changes = await write(canonical, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "skill-plugin",
      pluginManifest: { name: "ai-assets", version: "0.1.0" },
    });
    applyChangesOrThrow(root, changes);

    expect(fs.existsSync(path.join(root, "plugin.yaml"))).toBe(true);
    expect(fs.readFileSync(path.join(root, "plugin.yaml"), "utf8")).toContain("name: ai-assets");
    expect(fs.readFileSync(path.join(root, "__init__.py"), "utf8")).toContain("register_skill");
    expect(fs.existsSync(path.join(root, "skills", "demo", "SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "demo", "references", "notes.md"))).toBe(true);
    // MCP stays on workspace — not packed into skill-plugin.
    expect(fs.existsSync(path.join(root, "config.yaml"))).toBe(false);
    expect(fs.existsSync(path.join(root, "MEMORY.md"))).toBe(false);
  });

  it("reads flat skill-plugin skills and sidecars without workspace capabilities", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-read-"));
    roots.push(root);
    const canonical: CanonicalDocument = {
      context: { global: "workspace only" },
      mcp: { servers: { demo: { command: "node", args: ["server.js"] } } },
      skills: {
        "general/demo": {
          name: "demo",
          description: "Demo skill",
          content: "Do the demo.",
          prompt: "Do the demo.",
          references: { "notes.md": "Note body" },
          files: { "root.txt": "Root sidecar" },
        },
      },
    };
    applyChangesOrThrow(root, await write(canonical, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "skill-plugin",
    }));
    fs.mkdirSync(path.join(root, "cron"), { recursive: true });
    fs.writeFileSync(path.join(root, "cron", "jobs.json"), JSON.stringify({ job: { name: "keep out" } }));
    const tools = { hermes: { existing: true } };

    const readBack = await read({ scope: "project", artifactRoot: root, artifactKind: "skill-plugin", tools });

    expect(readBack.context).toBeUndefined();
    expect(readBack.mcp).toBeUndefined();
    expect(readBack.skills?.demo).toMatchObject({
      name: "demo",
      content: "Do the demo.",
      references: { "notes.md": "Note body" },
      files: { "root.txt": "Root sidecar" },
    });
    expect(readBack).not.toHaveProperty("tools");
    expect(tools).toEqual({ hermes: { existing: true } });
  });

  it("prefers explicit workspace over a contradictory skill-plugin marker", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-read-kind-"));
    roots.push(root);
    applyChangesOrThrow(root, await write(
      { skills: { demo: { content: "Plugin skill", prompt: "Plugin skill" } } },
      { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" },
    ));
    applyChangesOrThrow(root, await write(
      {
        context: { global: "Workspace context" },
        mcp: { servers: { workspace: { command: "node", args: ["workspace.js"] } } },
      },
      { scope: "project", artifactRoot: root, artifactKind: "workspace" },
    ));

    expect(detectArtifactKind(root)).toBe("skill-plugin");
    const workspace = await read({ scope: "project", artifactRoot: root, artifactKind: "workspace" });
    expect(workspace.context?.global).toBe("Workspace context");
    expect(Object.keys(workspace.mcp?.servers ?? {})).toEqual(["workspace"]);

    const plugin = await read({ scope: "project", artifactRoot: root, artifactKind: "plugin" });
    expect(plugin.context).toBeUndefined();
    expect(plugin.mcp).toBeUndefined();
    expect(Object.keys(plugin.skills ?? {})).toEqual(["demo"]);
  });

  it("rejects unsupported explicit Artifact kinds", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-read-invalid-kind-"));
    roots.push(root);
    await expect(read({ scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" }))
      .rejects.toThrow('Unsupported read artifactKind "compatible-bundle"');
  });

  it("rejects category collisions during flat skill-plugin conversion", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-collision-"));
    roots.push(root);
    await expect(
      write(
        {
          skills: {
            "general/check": { content: "General", prompt: "General" },
            "ops/check": { content: "Ops", prompt: "Ops" },
          },
        },
        { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" },
      ),
    ).rejects.toThrow('flatten multiple Canonical skills to "check"');
  });

  it("rejects unsafe flattened skill names", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-path-"));
    roots.push(root);
    await expect(
      write(
        {
          skills: {
            "../bad name": { content: "Escape", prompt: "Escape" },
          },
        },
        { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" },
      ),
    ).rejects.toThrow("safe single path segment");
  });

  it("refuses to overwrite a hand-authored __init__.py", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-own-"));
    roots.push(root);
    fs.writeFileSync(path.join(root, "__init__.py"), "MY_HAND_WRITTEN_CODE = 1\n");
    await expect(
      write({ skills: {} }, { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" }),
    ).rejects.toThrow("hand-authored __init__.py");
  });

  it("refuses marker-like comments with unrelated user code", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-skill-plugin-marker-"));
    roots.push(root);
    fs.writeFileSync(
      path.join(root, "__init__.py"),
      '# Auto-generated by ai-jue\nUSER_CODE = "preserve"\n',
    );
    await expect(
      write({ skills: {} }, { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" }),
    ).rejects.toThrow("hand-authored __init__.py");
  });
});

describe("hermes workspace skill sidecars", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("preserves references, scripts, and assets beside a portable skill", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-workspace-sidecars-"));
    roots.push(root);
    const changes = await write(
      {
        skills: {
          jot: {
            content: "Capture a task.",
            prompt: "Capture a task.",
            references: { "contract.md": "Reference" },
            scripts: { "validate.mjs": "export default true;\n" },
            assets: { "template.txt": "Template" },
          },
        },
      },
      { scope: "project", artifactRoot: root, artifactKind: "workspace" },
    );
    applyChangesOrThrow(root, changes);

    const skillRoot = path.join(root, "skills", "general", "jot");
    expect(fs.existsSync(path.join(skillRoot, "references", "contract.md"))).toBe(true);
    expect(fs.existsSync(path.join(skillRoot, "scripts", "validate.mjs"))).toBe(true);
    expect(fs.existsSync(path.join(skillRoot, "assets", "template.txt"))).toBe(true);
  });
});

describe("detectArtifactKind", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("does not claim a plain Python package as a skill-plugin", () => {
    // `__init__.py` is a near-universal Python package file; a coincidental
    // plugin.yaml must not turn auto-detection into a full-file overwrite.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-detect-py-"));
    roots.push(root);
    fs.writeFileSync(path.join(root, "__init__.py"), "def hand_written(): pass\n");
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: user-plugin\n");
    expect(detectArtifactKind(root)).toBeUndefined();
  });

  it("does not claim a layout from marker-like initializer text", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-detect-managed-"));
    roots.push(root);
    fs.writeFileSync(
      path.join(root, "__init__.py"),
      '"""Auto-generated by ai-jue — registers bundled skills only (no tools)."""\n',
    );
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: ai-assets\n");
    expect(detectArtifactKind(root)).toBeUndefined();
  });

  it("returns workspace for a Hermes workspace footprint", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-detect-ws-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, "skills"));
    expect(detectArtifactKind(root)).toBe("workspace");
  });
});
