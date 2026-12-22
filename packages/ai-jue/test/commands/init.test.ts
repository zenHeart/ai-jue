import fs from "fs";
import path from "path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { runInitFlow } from "../../src/commands/init";
import { handler as applyHandler } from "../../src/commands/apply";
import { initI18n } from "../../src/i18n";
import { createTempProject } from "../helpers/temp-project";

const originalCwd = process.cwd();
const roots: string[] = [];

beforeAll(async () => {
  await initI18n("en");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = 0;
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempProject(): string {
  const root = createTempProject("jue-init-extract-");
  roots.push(root);
  return root;
}

function write(relativePath: string, content: string): void {
  const absolutePath = path.join(process.cwd(), relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, content);
}

function seedClaudeProject(): void {
  write("CLAUDE.md", "Global Claude context\n");
  write(".claude/rules/style.md", "---\nglobs: '*.ts'\n---\nUse strict TypeScript.\n");
  write(".claude/commands/review.md", "---\ndescription: Review helper\n---\nReturn the command marker.\n");
  write(".claude/agents/helper.md", "---\nname: helper\n---\nYou are a helper.\n");
  write(".claude/skills/demo/SKILL.md", "---\nname: demo\ndescription: Demo skill\n---\nDemo skill body.\n");
  write(".claude/skills/demo/references/guide.md", "Nested reference\n");
  write(".claude/skills/demo/scripts/check.js", "export default true;\n");
  write(".claude/settings.json", JSON.stringify({
    hooks: {
      PreToolUse: [{ matcher: "Edit", hooks: [{ type: "command", command: "node check.js" }] }],
    },
  }));
  write(".mcp.json", JSON.stringify({
    mcpServers: {
      filesystem: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem"] },
    },
  }));
}

describe("jue init --from", () => {
  it("extracts a Claude project into .agents and generates an apply-ready config", async () => {
    const root = tempProject();
    process.chdir(root);
    seedClaudeProject();

    await runInitFlow({
      from: "claude",
      yes: true,
      ensurePresetInstalled: false,
      promptForAssetDir: false,
      cwd: root,
    });

    expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toContain("Global Claude context");
    expect(fs.existsSync(path.join(root, ".agents/rules/style.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/commands/review.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/agents/helper.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/skills/demo/references/guide.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/skills/demo/scripts/check.js"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/hooks/PreToolUse/index.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/mcp.json"))).toBe(true);

    const config = fs.readFileSync(path.join(root, "jue.config.js"), "utf8");
    expect(config).toContain("extensions:");
    expect(config).toContain("ai-jue-adapter-codex");
    expect(config).toContain("targets:");
  });

  it("previews extraction without writing .agents or config", async () => {
    const root = tempProject();
    process.chdir(root);
    seedClaudeProject();

    await runInitFlow({
      from: "claude",
      yes: true,
      dryRun: true,
      ensurePresetInstalled: false,
      promptForAssetDir: false,
      cwd: root,
    });

    expect(fs.existsSync(path.join(root, ".agents"))).toBe(false);
    expect(fs.existsSync(path.join(root, "jue.config.js"))).toBe(false);
  });

  it("adapts the extracted Canonical assets to Codex through the normal apply path", async () => {
    const root = tempProject();
    process.chdir(root);
    seedClaudeProject();
    await runInitFlow({
      from: "claude",
      yes: true,
      ensurePresetInstalled: false,
      promptForAssetDir: false,
      cwd: root,
    });

    const exitCode = await applyHandler({
      adapter: ["codex"],
      all: false,
      "dry-run": false,
      check: false,
      frozen: false,
      watch: false,
    } as any, { userHome: path.join(root, "home") });

    expect(process.exitCode).toBe(0);
    expect(fs.existsSync(path.join(root, ".agents/skills/demo/SKILL.md"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".agents/skills/demo/references/guide.md"))).toBe(true);
    expect(fs.readFileSync(path.join(root, "AGENTS.md"), "utf8")).toContain("Global Claude context");
  });

  it("supports direct cross-Agent apply --from without a pre-existing config", async () => {
    const root = tempProject();
    process.chdir(root);
    seedClaudeProject();

    const exitCode = await applyHandler({
      from: "claude",
      adapter: ["codex"],
      all: false,
      "dry-run": true,
      check: false,
      frozen: false,
      watch: false,
    } as any, { userHome: path.join(root, "home") });

    expect(process.exitCode).toBe(0);
    expect(fs.existsSync(path.join(root, "jue.config.js"))).toBe(false);
    expect(fs.existsSync(path.join(root, ".agents/skills/demo/SKILL.md"))).toBe(false);
  });
});
