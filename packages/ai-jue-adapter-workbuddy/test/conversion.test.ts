import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type Adapter, type CanonicalDocument } from "ai-jue-core";
import claude from "ai-jue-adapter-claude";
import codex from "ai-jue-adapter-codex";
import hermes from "ai-jue-adapter-hermes";
import openclaw from "ai-jue-adapter-openclaw";
import antigravity from "ai-jue-adapter-antigravity";
import extension from "../src";

const buddy = extension.adapters[0];
const dirs: string[] = [];
function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-workbuddy-"));
  dirs.push(root);
  return { scope: "project" as const, artifactRoot: root };
}
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

const skill = {
  name: "sample", description: "Read the sample", prompt: "Use references/sample.md.",
  references: { "sample.md": "Example reference", "nested/guide.md": "Nested example" },
  assets: { "sample.bin": { content: "/wA=", encoding: "base64" as const } },
};

describe("WorkBuddy conversion", () => {
  it.each([claude, codex, hermes, openclaw, antigravity].map((source) => [source.adapters[0].id, source.adapters[0]] as const))(
    "reads %s skill assets and writes a loadable WorkBuddy skill", async (_id, source: Adapter) => {
      const input = workspace(), output = workspace();
      applyChangesOrThrow(input.artifactRoot, await source.write({ skills: { sample: skill } }, input));
      const canonical = await source.read(input);
      applyChangesOrThrow(output.artifactRoot, await buddy.write(canonical, output));
      expect((await buddy.read(output)).skills?.sample).toMatchObject(skill);
      expect(fs.readFileSync(path.join(output.artifactRoot, ".workbuddy/skills/sample/assets/sample.bin"))).toEqual(Buffer.from([255, 0]));
      expect(await buddy.write(canonical, output)).toEqual([]);
    },
  );

  it("projects Claude context, rules, commands, agents, command hooks and scoped MCP", async () => {
    const input = workspace(), output = workspace();
    const doc: CanonicalDocument = {
      context: { global: "Project memory." },
      rules: { style: { globs: ["src/**"], prompt: "Sort imports." } },
      commands: { outline: { prompt: "Return the command marker." } },
      agents: { planner: { description: "Plan a skill transfer.", prompt: "List the target skill paths." } },
      hooks: { PostToolUse: { type: "command", matcher: "Read", script: "echo done", timeout: 2 } },
      mcp: { servers: { example: { command: "node", args: ["example.mjs"] } } },
    };
    applyChangesOrThrow(input.artifactRoot, await claude.adapters[0].write(doc, input));
    const source = await claude.adapters[0].read(input);
    applyChangesOrThrow(output.artifactRoot, await buddy.write(source, output));
    const settings = JSON.parse(fs.readFileSync(path.join(output.artifactRoot, ".workbuddy/settings.json"), "utf8"));
    expect(settings.hooks.PostToolUse[0]).toEqual({ matcher: "Read", hooks: [{ type: "command", command: "echo done", timeout: 2 }] });
    expect(await buddy.read(output)).toMatchObject(doc);
    expect(await buddy.write(source, output)).toEqual([]);
    expect(await buddy.confirm([], output)).toMatchObject({ status: "unconfirmed" });
  });

  it("keeps unrelated user skills and MCP entries", async () => {
    const ctx = { ...workspace(), scope: "user" as const };
    applyChangesOrThrow(ctx.artifactRoot, await buddy.write({ skills: { other: { prompt: "Keep me." } }, mcp: { servers: { old: { command: "old" } } } }, ctx));
    const changes = await buddy.write({ skills: { sample: skill }, mcp: { servers: { new: { command: "new" } } } }, ctx);
    expect(changes.every((change) => change.scope === "user" && change.path.startsWith(".workbuddy/"))).toBe(true);
    applyChangesOrThrow(ctx.artifactRoot, changes);
    const readback = await buddy.read(ctx);
    expect(Object.keys(readback.skills!).sort()).toEqual(["other", "sample"]);
    expect(Object.keys(readback.mcp!.servers!).sort()).toEqual(["new", "old"]);
    await expect(buddy.write({ rules: { style: { prompt: "Return jue-project-rule." } } }, ctx)).rejects.toThrow(/user scope/);
  });

  it("installs MCP from a mixed project in explicit user scope without copying project-only assets", async () => {
    const ctx = { ...workspace(), scope: "user" as const, skipUnsupported: true };
    const doc: CanonicalDocument = {
      mcp: { servers: { receipt: { command: "node", args: ["/example/receipt.cjs"] } } },
      agents: { planner: { prompt: "Return jue-project-agent." } },
      rules: { style: { prompt: "Return jue-project-rule." } },
      context: { global: "Project only." },
    };
    const changes = await buddy.write(doc, ctx);
    expect(changes.map(change => change.path)).toEqual([".workbuddy/mcp.json"]);
    applyChangesOrThrow(ctx.artifactRoot, changes);
    expect((await buddy.read(ctx)).mcp).toEqual(doc.mcp);
    expect(await buddy.write(doc, ctx)).toEqual([]);
    expect(await buddy.confirm([], ctx)).toMatchObject({ status: "unconfirmed", evidence: expect.stringContaining("trust and enable") });
  });

  it("round-trips skill invocation restrictions using native frontmatter", async () => {
    const ctx = workspace();
    const sample = { ...skill, allowedTools: ["Read"], disableModelInvocation: true, userInvocable: false };
    applyChangesOrThrow(ctx.artifactRoot, await buddy.write({ skills: { sample } }, ctx));
    const md = fs.readFileSync(path.join(ctx.artifactRoot, ".workbuddy/skills/sample/SKILL.md"), "utf8");
    expect(md).toContain("disable-model-invocation: true");
    expect(md).toContain("user-invocable: false");
    expect((await buddy.read(ctx)).skills?.sample).toMatchObject(sample);
  });

  it("flattens a categorized source skill and rejects ambiguous destination names", async () => {
    const ctx = workspace();
    const changes = await buddy.write({ skills: { "writing/sample": skill } }, ctx);
    expect(changes[0].path).toBe(".workbuddy/skills/sample/SKILL.md");
    await expect(buddy.write({ skills: { "writing/sample": skill, sample: skill } }, ctx)).rejects.toThrow(/Multiple source assets/);
    await expect(buddy.write({ skills: { "../sample": skill } }, ctx)).rejects.toThrow();
  });

  it("rejects unmappable hook events and literal MCP credentials", async () => {
    const ctx = workspace();
    await expect(buddy.write({ hooks: { AfterAgentThought: "echo sample" } }, ctx)).rejects.toThrow(/hook event/);
    await expect(buddy.write({ mcp: { servers: { example: { command: "node", env: { API_KEY: "literal-example" } } } } }, ctx)).rejects.toThrow();
  });
});
