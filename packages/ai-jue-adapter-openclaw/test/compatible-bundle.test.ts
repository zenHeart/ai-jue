import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

const CANONICAL: CanonicalDocument = {
  context: { global: "Bundle fixture context." },
  skills: {
    summarize: {
      name: "summarize",
      description: "Neutral fixture skill",
      content: "Summarize the content.",
      prompt: "Summarize the content.",
      references: { "guide.md": "Reference" },
      scripts: { "validate.mjs": "export default true;\n" },
      assets: { "template.txt": "Template" },
    },
  },
};

function artifactWriter(packageName: string) {
  const extension = require(packageName).default;
  const adapter = extension.adapters[0];
  return (canonical: CanonicalDocument, context: Record<string, unknown>) =>
    adapter.write(canonical, { ...context, artifactKind: "plugin" });
}

describe("openclaw compatible-bundle", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  it("prefers explicit workspace over a contradictory compatible-bundle marker", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-read-kind-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "mixed" }));
    fs.writeFileSync(path.join(root, "AGENTS.md"), "Workspace context.\n");
    fs.mkdirSync(path.join(root, "skills", "demo"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "skills", "demo", "SKILL.md"),
      "---\nname: demo\ndescription: Workspace skill\n---\nWorkspace body.\n",
    );

    const canonical = await read({ scope: "project", artifactRoot: root, artifactKind: "workspace" });
    expect(canonical.context?.global).toContain("Workspace context.");
    expect(canonical.skills?.demo).toMatchObject({ name: "demo", content: "Workspace body." });
  });

  it("fails closed when a compatible bundle is auto-detected", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-read-bundle-auto-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "bundle" }));

    await expect(read({ scope: "project", artifactRoot: root }))
      .rejects.toThrow("OpenClaw read supports workspace Artifacts only");
  });

  it("fails closed for an explicit compatible-bundle read", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-read-bundle-explicit-"));
    roots.push(root);
    await expect(read({ scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" }))
      .rejects.toThrow("OpenClaw read supports workspace Artifacts only");
  });

  it("rejects unsupported explicit Artifact kinds", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-read-invalid-kind-"));
    roots.push(root);
    await expect(read({ scope: "project", artifactRoot: root, artifactKind: "skill-plugin" }))
      .rejects.toThrow('Unsupported read artifactKind "skill-plugin"');
  });

  it("delegates to Claude plugin writer by default (no hooks) with skills + mcp", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-claude-"));
    roots.push(root);
    const withMcp: CanonicalDocument = {
      ...CANONICAL,
      mcp: {
        servers: {
          filesystem: {
            command: "npx",
            args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
            scope: "project",
          },
        },
      },
    };
    const changes = await write(withMcp, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "compatible-bundle",
      artifactWriter: artifactWriter("ai-jue-adapter-claude"),
      pluginManifest: { name: "jue-openclaw-bundle", version: "0.1.0" },
    });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".claude-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "references", "guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "scripts", "validate.mjs"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "assets", "template.txt"))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(root, ".mcp.json"), "utf8")).mcpServers.filesystem).toBeTruthy();
    // Workspace AGENTS.md must not be required for bundle mode.
    expect(fs.existsSync(path.join(root, "AGENTS.md"))).toBe(false);
  });

  it("delegates to Codex plugin writer when hooks are present (auto)", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-codex-"));
    roots.push(root);
    const withHooks: CanonicalDocument = {
      ...CANONICAL,
      hooks: {
        "command:new": {
          matcher: "*",
          type: "command",
          script: "echo hook",
          name: "command_new",
          description: "Hook",
          openclaw: { events: ["command:new"] },
          body: "",
        },
      },
    };
    const changes = await write(withHooks, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "compatible-bundle",
      artifactWriter: artifactWriter("ai-jue-adapter-codex"),
      pluginManifest: { name: "jue-openclaw-hooks", version: "0.1.0" },
    });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".codex-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".codex", "hooks.json"))).toBe(false);
    expect(fs.existsSync(path.join(root, "hooks", "command_new", "HOOK.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "hooks", "command_new", "handler.js"))).toBe(true);
  });

  it("keeps workspace write as the default kind", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-workspace-"));
    roots.push(root);
    const changes = await write(CANONICAL, { scope: "project", artifactRoot: root });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, "AGENTS.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "references", "guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "scripts", "validate.mjs"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "assets", "template.txt"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".claude-plugin"))).toBe(false);
  });

  it("rejects an invalid explicit bundle provider before producing changes", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-format-"));
    roots.push(root);
    await expect(
      write(CANONICAL, {
        scope: "project",
        artifactRoot: root,
        artifactKind: "compatible-bundle",
        toolsConfig: { bundleAdapter: "" },
      }),
    ).rejects.toThrow("tools.bundleAdapter must be a non-empty package name");
  });

  it("delegates to the Cursor plugin writer when the provider is explicit", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-cursor-"));
    roots.push(root);
    const withHooks: CanonicalDocument = {
      ...CANONICAL,
      hooks: {
        PostToolUse: { matcher: "Edit", type: "command", script: "echo hook" },
      },
    };
    const changes = await write(withHooks, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "compatible-bundle",
      artifactWriter: artifactWriter("ai-jue-adapter-cursor"),
      toolsConfig: { bundleAdapter: "ai-jue-adapter-cursor" },
      pluginManifest: {
        name: "jue-cursor-bundle",
        version: "0.2.0",
        variables: {
          apiKey: { type: "string", description: "Neutral fixture variable" },
        },
      },
    });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".cursor-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".claude-plugin"))).toBe(false);
    expect(fs.existsSync(path.join(root, ".codex-plugin"))).toBe(false);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, ".cursor-plugin", "plugin.json"), "utf8"));
    expect(manifest.name).toBe("jue-cursor-bundle");
    expect(manifest.variables.apiKey.type).toBe("string");
    expect(fs.existsSync(path.join(root, "skills", "summarize", "SKILL.md"))).toBe(true);
  });

  it("loads a bundle Adapter from target-private package metadata", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-adapter-"));
    roots.push(root);
    const changes = await write(CANONICAL, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "compatible-bundle",
      artifactWriter: artifactWriter("ai-jue-adapter-cursor"),
      toolsConfig: { bundleAdapter: "ai-jue-adapter-cursor" },
      pluginManifest: { name: "jue-custom-bundle", version: "0.1.0" },
    });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".cursor-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "summarize", "SKILL.md"))).toBe(true);
  });

  it("rejects an invalid target-private bundle Adapter value", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-adapter-invalid-"));
    roots.push(root);
    await expect(
      write(CANONICAL, {
        scope: "project",
        artifactRoot: root,
        artifactKind: "compatible-bundle",
        toolsConfig: { bundleAdapter: 42 },
      }),
    ).rejects.toThrow("tools.bundleAdapter must be a non-empty package name");
  });

  it("does not select Cursor when auto sees hooks", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-bundle-auto-hooks-"));
    roots.push(root);
    const withHooks: CanonicalDocument = {
      ...CANONICAL,
      hooks: {
        "command:new": {
          matcher: "*",
          type: "command",
          script: "echo hook",
          name: "command_new",
          description: "Hook",
          openclaw: { events: ["command:new"] },
          body: "",
        },
      },
    };
    const changes = await write(withHooks, {
      scope: "project",
      artifactRoot: root,
      artifactKind: "compatible-bundle",
      artifactWriter: artifactWriter("ai-jue-adapter-codex"),
      toolsConfig: { bundleAdapter: "ai-jue-adapter-codex" },
      pluginManifest: { name: "jue-openclaw-hooks", version: "0.1.0" },
    });
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".codex-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".cursor-plugin"))).toBe(false);
  });
});
