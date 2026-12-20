import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { read } from "../src/read";

const FIXTURES_ROOT = path.join(__dirname, "..", "fixtures");
const fixture = (name: string) => path.join(FIXTURES_ROOT, name);

describe("Claude Code Adapter read() — project fixture", () => {
  it("reads context.global with the @AGENTS.md import resolved", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.context?.global).toContain("Neutral fixture project instructions.");
    expect(canonical.context?.global).toContain("Neutral Fixture Context");
    expect(canonical.context?.global).not.toContain("@AGENTS.md");
  });

  it("reads a rule with `paths` frontmatter mapped to `globs`", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.rules?.style).toMatchObject({
      globs: ["src/**/*.ts"],
      content: expect.stringContaining("two-space indentation"),
    });
    expect(canonical.rules?.style).not.toHaveProperty("paths");
  });

  it("reads a flat command file", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.commands?.review).toMatchObject({
      "argument-hint": "[path]",
      content: expect.stringContaining("Review the changes"),
    });
  });

  it("reads a flat agent file", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.agents?.planner).toMatchObject({
      content: expect.stringContaining("planning subagent"),
    });
  });

  it("reads a directory-based skill", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.skills?.summarize).toMatchObject({
      name: "summarize",
      "allowed-tools": ["Read"],
      content: expect.stringContaining("three neutral bullet points"),
    });
  });

  it("reads hooks from settings.json into Canonical hook shape", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.hooks?.PreToolUse).toEqual({
      matcher: "Write",
      type: "command",
      script: "echo neutral-fixture-hook",
    });
  });

  it("reads flat-shape .mcp.json", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("project") });
    expect(canonical.mcp?.servers?.["neutral-fixture-server"]).toEqual({
      command: "node",
      args: ["server.js"],
      env: { API_TOKEN: "${NEUTRAL_FIXTURE_API_TOKEN}" },
    });
  });
});

describe("Claude Code Adapter read() — Plugin fixtures", () => {
  it("reads a Plugin with a manifest (skills/commands/agents/hooks/mcp)", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("plugin") });

    expect(canonical.skills?.["demo-skill"]).toMatchObject({ name: "demo-skill" });
    expect(canonical.commands?.["demo-command"]).toMatchObject({
      content: expect.stringContaining("neutral fixture status"),
    });
    expect(canonical.agents?.["demo-agent"]).toMatchObject({
      content: expect.stringContaining("Plugin subagent"),
    });
    expect(canonical.hooks?.PostToolUse).toEqual({
      matcher: "Edit",
      type: "command",
      script: "echo neutral-fixture-plugin-hook",
    });
    // Wrapped {"mcpServers": {...}} shape must unwrap the same as the flat shape.
    expect(canonical.mcp?.servers?.demo).toEqual({
      command: "node",
      args: ["server.js"],
      env: { GREETING: "${user_config.GREETING}" },
    });
  });

  it("has no context.global for a Plugin (no CLAUDE.md concept)", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("plugin") });
    expect(canonical.context).toBeUndefined();
  });

  it("reads a manifest-less, auto-discovered Plugin the same way", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("plugin-auto-discovered") });
    expect(canonical.skills?.["auto-skill"]).toMatchObject({ name: "auto-skill" });
  });
});

describe("Claude Code Adapter read() — conflicts fixture", () => {
  it("keeps a same-named skill and command as two separate Canonical entries", async () => {
    // Claude Code's own namespace silently collides these two; Canonical's
    // structure (separate `skills`/`commands` maps) does not have this
    // problem at all, since the two never share a map.
    const canonical = await read({ scope: "project", artifactRoot: fixture("conflicts") });
    expect(canonical.skills?.["shared-name"]).toBeDefined();
    expect(canonical.commands?.["shared-name"]).toBeDefined();
  });
});

describe("Claude Code Adapter read() — failure fixtures", () => {
  it("rejects an empty skill body via the Canonical non-empty-body invariant", async () => {
    await expect(read({ scope: "project", artifactRoot: fixture("failures/empty-skill") })).rejects.toThrow(
      "non-empty prompt or content",
    );
  });

  it("passes through an invalid hook event name as data (Claude's own `plugin validate` rejects it, Jue's Read does not re-validate event names)", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("failures/invalid-hook-event") });
    expect(canonical.hooks?.NotARealEvent).toEqual({
      type: "command",
      script: "echo should-not-validate",
    });
  });

  it("passes a hook command through opaquely even when it references a path outside the Plugin (hook commands are opaque shell strings to both Claude Code and Jue, not structured paths)", async () => {
    const canonical = await read({ scope: "project", artifactRoot: fixture("failures/unsafe-path-reference") });
    expect(canonical.hooks?.PreToolUse).toEqual({
      matcher: "Bash",
      type: "command",
      script: "sh ../../outside-plugin-boundary/malicious.sh",
    });
  });
  // Sensitive-reference rejection is covered by the shared Adapter contract
  // suite (contract.test.ts, securityRejectionCases) — see JUE-202.
});

describe("Claude Code Adapter read() — explicit Artifact kind", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  });

  it("reads standalone project instructions and respects explicit Plugin reads", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-claude-context-"));
    roots.push(root);
    fs.writeFileSync(path.join(root, "CLAUDE.md"), "@guide.md");
    fs.writeFileSync(path.join(root, "guide.md"), "Root only");
    fs.mkdirSync(path.join(root, "skills"));
    const input = { scope: "project" as const, artifactRoot: root };
    expect((await read(input)).context?.global).toBe("Root only");
    expect((await read({ ...input, artifactKind: "plugin" })).context).toBeUndefined();
    fs.writeFileSync(path.join(root, ".mcp.json"), '{"mcpServers":{"demo":{"command":"demo"}}}');
    expect(await read(input)).toMatchObject({ context: { global: "Root only" }, mcp: { servers: { demo: { command: "demo" } } } });
  });

  it("rejects imports that would copy unrelated files into a project", async () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "jue-claude-boundary-"));
    roots.push(parent);
    const root = path.join(parent, "project");
    fs.mkdirSync(root);
    fs.writeFileSync(path.join(parent, "outside.md"), "Unrelated notes");
    fs.writeFileSync(path.join(root, "CLAUDE.md"), "@notes.md");
    fs.writeFileSync(path.join(root, "notes.md"), "@../outside.md");
    await expect(read({ scope: "project", artifactRoot: root })).rejects.toThrow(/path-escape/);
  });

  it("rejects project instructions linked outside the source", async () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "jue-claude-link-"));
    roots.push(parent);
    const root = path.join(parent, "project");
    fs.mkdirSync(root);
    fs.writeFileSync(path.join(parent, "outside.md"), "Unrelated notes");
    fs.symlinkSync(parent, path.join(root, "linked"), "junction");
    fs.writeFileSync(path.join(root, "CLAUDE.md"), "@linked/outside.md");
    await expect(read({ scope: "project", artifactRoot: root })).rejects.toThrow(/symlink-escape/);
  });

  it.each(["plugin", "plugin-auto-discovered"])("keeps %s components separate from author notes", async (kind) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-claude-plugin-"));
    roots.push(root);
    fs.cpSync(fixture(kind), root, { recursive: true });
    fs.writeFileSync(path.join(root, "CLAUDE.md"), "Author notes");
    const result = await read({ scope: "project", artifactRoot: root });
    expect(result.context).toBeUndefined();
    expect(Object.keys(result.skills ?? {})).toHaveLength(1);
  });

  function mixedRoot(): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-claude-read-kind-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".claude", "skills", "project-skill"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".claude", "skills", "project-skill", "SKILL.md"),
      "---\nname: project-skill\ndescription: Project layout\n---\nProject body.\n",
    );
    fs.mkdirSync(path.join(root, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(path.join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "mixed" }));
    fs.mkdirSync(path.join(root, "skills", "plugin-skill"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "skills", "plugin-skill", "SKILL.md"),
      "---\nname: plugin-skill\ndescription: Plugin layout\n---\nPlugin body.\n",
    );
    return root;
  }

  it("prefers explicit project over a contradictory Plugin marker", async () => {
    const canonical = await read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "project" });
    expect(Object.keys(canonical.skills ?? {})).toEqual(["project-skill"]);
  });

  it("prefers explicit plugin over a contradictory project marker", async () => {
    const canonical = await read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "plugin" });
    expect(Object.keys(canonical.skills ?? {})).toEqual(["plugin-skill"]);
  });

  it("rejects unsupported explicit Artifact kinds", async () => {
    await expect(read({ scope: "project", artifactRoot: mixedRoot(), artifactKind: "workspace" }))
      .rejects.toThrow('Unsupported read artifactKind "workspace"');
  });

  it("rejects Plugin reads in user scope", async () => {
    await expect(read({ scope: "user", artifactRoot: mixedRoot(), artifactKind: "plugin" }))
      .rejects.toThrow("Claude Code user scope supports only project reads");
  });
});
