import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { read } from "../src/read";

const FIXTURES_ROOT = path.join(__dirname, "..", "fixtures");

describe("cursor read()", () => {
  it("reads the project fixture into Canonical DSL", async () => {
    const canonical = await read({ scope: "project", artifactRoot: path.join(FIXTURES_ROOT, "project") });
    expect(canonical.context?.global).toContain("Neutral shared context");
    expect(canonical.rules?.style).toMatchObject({
      description: "Neutral style rule",
      alwaysApply: true,
    });
    expect(canonical.commands?.review).toMatchObject({ description: "Neutral review command" });
    expect(canonical.skills?.summarize).toMatchObject({ name: "summarize" });
    expect(canonical.agents?.planner).toMatchObject({ description: "Neutral planner agent" });
    expect(canonical.hooks?.PostToolUse).toMatchObject({
      script: "echo neutral-fixture-project-hook",
      matcher: "Edit",
    });
    expect(canonical.mcp?.servers?.demo).toMatchObject({ command: "node" });
  });

  it("reads the plugin fixture into Canonical DSL without context.global", async () => {
    const canonical = await read({ scope: "project", artifactRoot: path.join(FIXTURES_ROOT, "plugin") });
    expect(canonical.context).toBeUndefined();
    expect(canonical.rules?.style).toBeDefined();
    expect(canonical.hooks?.PostToolUse).toMatchObject({
      script: "echo neutral-fixture-plugin-hook",
    });
    expect(canonical.mcp?.servers?.demo?.env?.TOKEN).toBe("${DEMO_TOKEN}");
  });

  it("reads the minimal plugin fixture", async () => {
    const canonical = await read({ scope: "project", artifactRoot: path.join(FIXTURES_ROOT, "plugin-minimal") });
    expect(canonical.skills?.minimal).toMatchObject({ name: "minimal" });
    expect(canonical.rules).toBeUndefined();
  });

  it("falls back to project layout when no layout marker exists", async () => {
    // 回归:isProjectLayout 判定会把无 `.cursor/` 的目录误判为 plugin;
    // detectArtifactKind 无标记时返回 undefined,应回退 project 而非 plugin。
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-read-empty-"));
    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(canonical.context?.global).toBeUndefined();
    expect(canonical.rules).toBeUndefined();
  });
});

describe("cursor read() — explicit Artifact kind and private outbox", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  });

  function mixedRoot(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-read-kind-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".cursor"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".cursor", "mcp.json"),
      JSON.stringify({ mcpServers: { project: { command: "node", args: ["project.js"] } } }),
    );
    fs.mkdirSync(path.join(root, ".cursor-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".cursor-plugin", "plugin.json"), JSON.stringify({ name: "mixed" }));
    fs.writeFileSync(
      path.join(root, "mcp.json"),
      JSON.stringify({ mcpServers: { plugin: { command: "node", args: ["plugin.js"] } } }),
    );
    return root;
  }

  it("prefers explicit project over a contradictory Plugin marker", async () => {
    const canonical = await read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "project" });
    expect(Object.keys(canonical.mcp?.servers ?? {})).toEqual(["project"]);
  });

  it("prefers explicit plugin over a contradictory project marker", async () => {
    const canonical = await read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "plugin" });
    expect(Object.keys(canonical.mcp?.servers ?? {})).toEqual(["plugin"]);
  });

  it("rejects unsupported explicit Artifact kinds", async () => {
    await expect(read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "workspace" }))
      .rejects.toThrow('Unsupported read artifactKind "workspace"');
  });

  it("writes private Cursor settings to the caller outbox without leaking into Canonical", async () => {
    const root = mixedRoot();
    fs.writeFileSync(path.join(root, ".cursorignore"), "dist/\n");
    fs.writeFileSync(path.join(root, ".cursorindexingignore"), "cache/\n");
    fs.writeFileSync(path.join(root, ".cursor", "settings.json"), JSON.stringify({ temperature: 0.3 }));
    const tools = { cursor: { existing: true }, hermes: { cron: ["keep"] } };

    const canonical = await read({ scope: "project", artifactRoot: root, artifactKind: "project", tools });

    expect(canonical).not.toHaveProperty("tools");
    expect(tools.cursor).toEqual({ existing: true, ignore: ["dist/"], indexingIgnore: ["cache/"], temperature: 0.3 });
    expect(tools.hermes).toEqual({ cron: ["keep"] });
  });
});
