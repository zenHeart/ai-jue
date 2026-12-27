import fs from "fs";
import path from "path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { handler, runInitFlow } from "../../src/commands/init";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../../src/builtin-adapter-bootstrap";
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
  it.each(["codex", "antigravity", "openclaw"])("retains the handwritten %s instructions during capture", async from => {
    const cwd = tempProject();
    process.chdir(cwd);
    const original = "Keep the checklist.\r\nRecord the outcome.\r\n";
    write("AGENTS.md", original);
    const options = { from, cwd, yes: true, ensurePresetInstalled: false };
    await runInitFlow({ ...options, dryRun: true });
    expect(fs.existsSync("jue.config.js")).toBe(false);
    await runInitFlow(options);
    await runInitFlow(options);
    expect(fs.existsSync("jue.config.js")).toBe(true);
    expect(fs.readFileSync("AGENTS.md", "utf8")).toBe(original);
  });

  it("captures Agy rules and agents in place when only Markdown formatting differs", async () => {
    const cwd = tempProject();
    process.chdir(cwd);
    const rule = "---\ntrigger: model_decision\ndescription: Verify evidence\n---\n\nInclude proof.\n";
    const agent = "---\nname: verifier\ndescription: Inspect the handoff\n---\n\nCheck the proof.\n";
    write(".agents/rules/evidence.md", rule);
    write(".agents/agents/verifier.md", agent);
    const options = { from: "antigravity", cwd, yes: true, ensurePresetInstalled: false };
    await runInitFlow(options);
    await runInitFlow(options);
    expect(fs.readFileSync(".agents/rules/evidence.md", "utf8")).toBe(rule);
    expect(fs.readFileSync(".agents/agents/verifier.md", "utf8")).toBe(agent);
  });

  it("keeps managed instructions separate from a handwritten source", async () => {
    const cwd = tempProject();
    process.chdir(cwd);
    const original = "Local notes.\n<!-- AI-JUE:START -->\nGenerated notes.\n<!-- AI-JUE:END -->\n";
    write("AGENTS.md", original);
    await expect(runInitFlow({ from: "codex", cwd, yes: true, ensurePresetInstalled: false }))
      .rejects.toThrow("AGENTS.md");
    expect(fs.existsSync("jue.config.js")).toBe(false);
    expect(fs.readFileSync("AGENTS.md", "utf8")).toBe(original);
  });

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

it("uses the selected host composition for explicit skill capture without falling back", async () => {
  const root = tempProject();
  process.chdir(root);
  const original = "---\nname: demo\ndescription: Demo skill\n---\nComposition capture marker.\n";
  write(".claude/skills/demo/SKILL.md", original);
  const composition = BUILTIN_ADAPTER_BOOTSTRAP
    .filter(entry => entry.inventoryId === "claude")
    .map(entry => ({ ...entry, inventoryId: "codex" }));
  expect(composition).toHaveLength(1);
  const args = { from: "codex", scope: "project", skill: ["demo"] } as any;
  await expect(handler({ ...args, "dry-run": true }, { composition })).resolves.toBeUndefined();
  expect(fs.existsSync(".agents/skills/demo/SKILL.md")).toBe(false);
  await handler(args, { composition });
  expect(fs.readFileSync(".agents/skills/demo/SKILL.md", "utf8")).toContain("Composition capture marker.");
  expect(fs.readFileSync(".claude/skills/demo/SKILL.md", "utf8")).toBe(original);
  await expect(handler({ ...args, "dry-run": true }, { composition: [] })).rejects.toThrow();
});
