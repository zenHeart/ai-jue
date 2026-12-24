import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { CapabilityRegistry, parseFrontmatter, type CanonicalDocument } from "ai-jue-core";
import {
  CanonicalWriteConflictError,
  writeCanonicalDocument,
} from "../src/canonical-writer";
import { loadAssetsFromDir } from "../src/preset";
import { resolveFinalConfig, RESOLVED_EXTENSION_CAPABILITIES } from "../src/resolver";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-canonical-writer-"));
  roots.push(root);
  return root;
}

function fullDocument(): CanonicalDocument {
  return {
    context: { global: "Global context\n" },
    rules: {
      style: { content: "Use TypeScript.\n", globs: ["*.ts"], alwaysApply: true },
    },
    commands: {
      review: { prompt: "Return the command marker.\n", description: "Review helper" },
    },
    skills: {
      demo: {
        content: "Demo skill body.\n",
        description: "Demo skill",
        references: { "guides/start.md": "Start here\n" },
        scripts: { "check.js": "export default true;\n" },
        assets: { "template.txt": "Template\n" },
        files: {
          "nested/data.bin": {
            content: Buffer.from([0, 1, 2, 255]).toString("base64"),
            encoding: "base64",
          },
        },
      },
    },
    agents: {
      helper: { content: "You are a helper.\n", skills: ["demo"] },
    },
    hooks: {
      PreToolUse: [{ script: "node check.js", matcher: "Edit" }],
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

describe("writeCanonicalDocument", () => {
  it("validates captured Extension values and rejects untrusted, lossy or conflicting writes", async () => {
    const root = tempRoot();
    const registry = new CapabilityRegistry([{ owner: "neutral-provider", registration: {
      type: "neutral/badge", version: "1.0.0",
      schema: { parse: value => {
        if (typeof value !== "string") throw new Error("expected string");
        return value;
      } },
      load: async () => { throw new Error("capture replay must not invoke a source loader"); },
      merge: (_, right) => right,
    } }]);
    const document = { extensions: { neutral: { badge: "reviewed" } } };
    const relative = ".agents/extensions.json";
    expect(() => writeCanonicalDocument(document, root)).toThrow(/trusted registry/);
    expect(() => writeCanonicalDocument({ extensions: { neutral: { unknown: "x" } } }, root, { registry })).toThrow(/not registered/);
    expect(() => writeCanonicalDocument({ extensions: { neutral: { badge: 1 } } }, root, { registry })).toThrow(/expected string/);
    expect(writeCanonicalDocument(document, root, { registry, dryRun: true }).files.map(file => file.path)).toEqual([relative]);
    expect(fs.existsSync(path.join(root, relative))).toBe(false);
    expect(writeCanonicalDocument(document, root, { registry }).written).toEqual([relative]);
    expect(writeCanonicalDocument(document, root, { registry }).unchanged).toEqual([relative]);
    expect(() => writeCanonicalDocument({ extensions: { neutral: { badge: "different" } } }, root, { registry })).toThrow(CanonicalWriteConflictError);
    await expect(resolveFinalConfig({}, { configRoot: root })).rejects.toThrow(/trusted registry/);
    const resolved = await resolveFinalConfig({}, { configRoot: root, registry });
    expect((resolved as any)[RESOLVED_EXTENSION_CAPABILITIES]).toEqual(document.extensions);
    fs.writeFileSync(path.join(root, relative), JSON.stringify({ neutral: { unknown: "x" } }));
    await expect(resolveFinalConfig({}, { configRoot: root, registry })).rejects.toThrow(/not registered/);
    fs.writeFileSync(path.join(root, relative), JSON.stringify({ neutral: { badge: 1 } }));
    await expect(resolveFinalConfig({}, { configRoot: root, registry })).rejects.toThrow(/expected string/);
    const lossy = new CapabilityRegistry([{ owner: "lossy", registration: {
      type: "neutral/badge", version: "1.0.0",
      schema: { parse: () => ({ value: undefined }) }, load: async () => ({}), merge: (_, right) => right,
    } }]);
    expect(() => writeCanonicalDocument(document, root, { registry: lossy })).toThrow(/losslessly JSON-serializable/);
  });

  it("preserves metadata, body and nested attachment conflicts even for Markdown files", () => {
    const root = tempRoot();
    const original = {
      rules: { evidence: { description: "Original", content: "Keep this rule." } },
      agents: { verifier: { content: "Keep this role." } },
      skills: { review: { content: "Verify.", references: { "SKILL.md": "Keep this attachment.\n" } } },
    };
    writeCanonicalDocument(original, root);
    const result = writeCanonicalDocument({
      rules: { evidence: { description: "Changed", content: "Keep this rule." } },
      agents: { verifier: { content: "Changed role." } },
      skills: { review: { content: "Verify.", references: { "SKILL.md": "Keep this attachment." } } },
    }, root, { dryRun: true });
    expect(result.conflicts).toEqual([
      ".agents/agents/verifier.md", ".agents/rules/evidence.md", ".agents/skills/review/references/SKILL.md",
    ]);
  });

  it("round-trips metadata named like Skill attachments on flat Markdown assets", async () => {
    const root = tempRoot();
    const metadata = {
      files: ["src/*.ts"],
      references: ["team/checklist.md"],
      scripts: { verify: "verify-marker" },
      assets: { guide: "guide-marker" },
    };
    const document = {
      rules: { scope: { ...metadata, content: "Scope marker" } },
      commands: { handoff: { ...metadata, prompt: "Command marker" } },
      agents: { verifier: { ...metadata, content: "Agent marker" } },
    };
    expect(writeCanonicalDocument(document, root).written).toHaveLength(3);
    const loaded = await loadAssetsFromDir(path.join(root, ".agents"));
    expect(loaded.rules?.scope).toMatchObject(document.rules.scope);
    expect(loaded.commands?.handoff).toMatchObject(document.commands.handoff);
    expect(loaded.agents?.verifier).toMatchObject(document.agents.verifier);
    expect(writeCanonicalDocument(document, root).unchanged).toHaveLength(3);

    const changed = { rules: { scope: { ...document.rules.scope, files: ["tests/*.ts"] } } };
    expect(writeCanonicalDocument(changed, root, { dryRun: true }).conflicts)
      .toEqual([".agents/rules/scope.md"]);
    expect(() => writeCanonicalDocument(changed, root)).toThrow(CanonicalWriteConflictError);
    expect(writeCanonicalDocument(document, root).unchanged).toHaveLength(3);
  });

  it("writes every Canonical capability and nested Skill bundle losslessly", async () => {
    const root = path.join(tempRoot(), "project");
    const result = writeCanonicalDocument(fullDocument(), root);

    expect(result.written).toContain("AGENTS.md");
    expect(result.written).toContain(".agents/rules/style.md");
    expect(result.written).toContain(".agents/commands/review.md");
    expect(result.written).toContain(".agents/skills/demo/SKILL.md");
    const entry = fs.readFileSync(path.join(root, ".agents/skills/demo/SKILL.md"), "utf8");
    expect(parseFrontmatter(entry).attributes).toEqual({ description: "Demo skill" });
    expect(result.written).toContain(".agents/skills/demo/references/guides/start.md");
    expect(result.written).toContain(".agents/skills/demo/scripts/check.js");
    expect(result.written).toContain(".agents/skills/demo/assets/template.txt");
    expect(result.written).toContain(".agents/skills/demo/nested/data.bin");
    expect(result.written).toContain(".agents/agents/helper.md");
    expect(result.written).toContain(".agents/hooks/PreToolUse/index.json");
    expect(result.written).toContain(".agents/mcp.json");
    expect(fs.existsSync(path.join(root, ".agents/tools"))).toBe(false);

    expect(fs.readFileSync(path.join(root, ".agents/skills/demo/nested/data.bin"))).toEqual(
      Buffer.from([0, 1, 2, 255]),
    );
    expect(JSON.parse(fs.readFileSync(path.join(root, ".agents/hooks/PreToolUse/index.json"), "utf8"))).toEqual([
      { script: "node check.js", matcher: "Edit" },
    ]);

    const loaded = await loadAssetsFromDir(path.join(root, ".agents"));
    expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toBe("Global context\n");
    expect(loaded.rules?.style).toMatchObject({
      content: "Use TypeScript.\n",
      globs: ["*.ts"],
      alwaysApply: true,
    });
    expect(loaded.commands?.review).toMatchObject({ prompt: "Return the command marker.\n" });
    expect(loaded.skills?.demo).toMatchObject({
      content: "Demo skill body.\n",
      references: { "guides/start.md": "Start here\n" },
      files: {
        "nested/data.bin": {
          content: Buffer.from([0, 1, 2, 255]).toString("base64"),
          encoding: "base64",
        },
      },
    });
    expect(loaded.agents?.helper).toMatchObject({ content: "You are a helper.\n" });
    expect(loaded.hooks?.PreToolUse).toEqual([{ script: "node check.js", matcher: "Edit" }]);
    expect(loaded.mcp?.servers?.filesystem?.env?.TOKEN).toBe("${TOKEN}");

  });

  it("preflights dry-run without creating the asset root", () => {
    const root = path.join(tempRoot(), "project");
    const result = writeCanonicalDocument(fullDocument(), root, { dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.files.length).toBeGreaterThan(0);
    expect(result.written).toEqual([]);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("refuses to overwrite different existing files before writing anything", () => {
    const root = path.join(tempRoot(), "project");
    fs.mkdirSync(path.join(root, ".agents/rules"), { recursive: true });
    fs.writeFileSync(path.join(root, ".agents/rules/style.md"), "User-owned rule\n");

    expect(() => writeCanonicalDocument(fullDocument(), root)).toThrow(CanonicalWriteConflictError);
    expect(fs.existsSync(path.join(root, ".agents/commands/review.md"))).toBe(false);
    expect(fs.readFileSync(path.join(root, ".agents/rules/style.md"), "utf8")).toBe("User-owned rule\n");
  });

  it("rejects literal credentials with a runtime-placeholder hint", () => {
    const root = path.join(tempRoot(), "project");
    const document = fullDocument();
    document.rules!.style!.content = "const token = 'sk-live-test-fixture';\n";

    expect(() => writeCanonicalDocument(document, root)).toThrow(/\$\{ENV_VAR\}/);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("rejects literal credentials in Skill bodies and support files before writing", () => {
    const root = path.join(tempRoot(), "project");
    const document = fullDocument();
    document.skills!.demo!.references!["guides/start.md"] = "sk-live-test-fixture";

    expect(() => writeCanonicalDocument(document, root)).toThrow(/literal credential/);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("rejects path traversal in Canonical item ids", () => {
    const parent = tempRoot();
    const root = path.join(parent, "project");
    const document = fullDocument();
    document.skills = { "../escape": { content: "Escape" } };

    expect(() => writeCanonicalDocument(document, root)).toThrow(/path|escape|relative/i);
    expect(fs.existsSync(path.join(parent, "escape"))).toBe(false);
  });
});
