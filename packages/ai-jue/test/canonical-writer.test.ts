import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import type { CanonicalDocument } from "ai-jue-core";
import {
  CanonicalWriteConflictError,
  writeCanonicalDocument,
} from "../src/canonical-writer";
import { loadAssetsFromDir } from "../src/preset";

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
      review: { prompt: "Review the change.\n", description: "Review helper" },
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
  it("writes every Canonical capability and nested Skill bundle losslessly", async () => {
    const root = path.join(tempRoot(), ".ai");
    const result = writeCanonicalDocument(fullDocument(), root, {
      tools: { cursor: { pluginManifest: { name: "demo-pack" } } },
    });

    expect(result.written).toContain("AGENTS.md");
    expect(result.written).toContain("rules/style.md");
    expect(result.written).toContain("commands/review.md");
    expect(result.written).toContain("skills/demo/SKILL.md");
    expect(result.written).toContain("skills/demo/references/guides/start.md");
    expect(result.written).toContain("skills/demo/scripts/check.js");
    expect(result.written).toContain("skills/demo/assets/template.txt");
    expect(result.written).toContain("skills/demo/nested/data.bin");
    expect(result.written).toContain("agents/helper.md");
    expect(result.written).toContain("hooks/PreToolUse/index.json");
    expect(result.written).toContain("mcp.json");
    expect(result.written).toContain("tools/cursor/config.json");

    expect(fs.readFileSync(path.join(root, "skills/demo/nested/data.bin"))).toEqual(
      Buffer.from([0, 1, 2, 255]),
    );
    expect(JSON.parse(fs.readFileSync(path.join(root, "hooks/PreToolUse/index.json"), "utf8"))).toEqual([
      { script: "node check.js", matcher: "Edit" },
    ]);

    const loaded = await loadAssetsFromDir(root);
    expect(loaded.context?.global).toBe("Global context\n");
    expect(loaded.rules?.style).toMatchObject({
      content: "Use TypeScript.\n",
      globs: ["*.ts"],
      alwaysApply: true,
    });
    expect(loaded.commands?.review).toMatchObject({ prompt: "Review the change.\n" });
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
    expect(loaded.tools?.cursor?.pluginManifest).toEqual({ name: "demo-pack" });
  });

  it("preflights dry-run without creating the asset root", () => {
    const root = path.join(tempRoot(), ".ai");
    const result = writeCanonicalDocument(fullDocument(), root, { dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.files.length).toBeGreaterThan(0);
    expect(result.written).toEqual([]);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("refuses to overwrite different existing files before writing anything", () => {
    const root = path.join(tempRoot(), ".ai");
    fs.mkdirSync(path.join(root, "rules"), { recursive: true });
    fs.writeFileSync(path.join(root, "rules/style.md"), "User-owned rule\n");

    expect(() => writeCanonicalDocument(fullDocument(), root)).toThrow(CanonicalWriteConflictError);
    expect(fs.existsSync(path.join(root, "commands/review.md"))).toBe(false);
    expect(fs.readFileSync(path.join(root, "rules/style.md"), "utf8")).toBe("User-owned rule\n");
  });

  it("rejects literal credentials with a runtime-placeholder hint", () => {
    const root = path.join(tempRoot(), ".ai");
    const document = fullDocument();
    document.rules!.style!.content = "const token = 'sk-live-test-fixture';\n";

    expect(() => writeCanonicalDocument(document, root)).toThrow(/\$\{ENV_VAR\}/);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("rejects literal credentials in Skill bodies and support files before writing", () => {
    const root = path.join(tempRoot(), ".ai");
    const document = fullDocument();
    document.skills!.demo!.references!["guides/start.md"] = "sk-live-test-fixture";

    expect(() => writeCanonicalDocument(document, root)).toThrow(/literal credential/);
    expect(fs.existsSync(root)).toBe(false);
  });

  it("rejects path traversal in Canonical item ids", () => {
    const parent = tempRoot();
    const root = path.join(parent, ".ai");
    const document = fullDocument();
    document.skills = { "../escape": { content: "Escape" } };

    expect(() => writeCanonicalDocument(document, root)).toThrow(/path|escape|relative/i);
    expect(fs.existsSync(path.join(parent, "escape"))).toBe(false);
  });
});
