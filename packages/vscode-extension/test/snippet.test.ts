import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

const snippets = JSON.parse(fs.readFileSync(path.join(__dirname, "../snippets/snippets.json"), "utf8"));
const template = snippets["jue.config.js Template"];
const cli = path.join(path.dirname(require.resolve("ai-jue/package.json")), "dist/cli.js");

it.each([
  ["commonjs", "codex", ".agents"],
  ["module", "claude", ".claude"],
])("applies the %s snippet to %s and checks project MCP delivery without replacing existing commands", (type, target, folder) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-snippet-"));
  try {
    const cwd = path.join(home, "project");
    const env = {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT,
      HOME: home, USERPROFILE: home, JUE_HOME: path.join(home, ".ai-jue"),
      AI_JUE_DISABLE_AUTO_INSTALL: "1", npm_config_offline: "true",
    };
    fs.mkdirSync(cwd);
    execFileSync("git", ["init", "--quiet"], { cwd, env });
    fs.writeFileSync(path.join(cwd, "package.json"), JSON.stringify({ type }));
    const command = path.join(cwd, ".claude/commands/keep.md");
    fs.mkdirSync(path.dirname(command), { recursive: true });
    fs.writeFileSync(command, "Original command marker");
    const config = path.join(cwd, "jue.config.js");
    expect(template.prefix).toBe("jue-config");
    const render = (lines: string[]) => lines.join("\n")
      .replace("${1|module.exports =,export default|}", type === "module" ? "export default" : "module.exports =")
      .replace("${2|codex,claude|}", target).replace("$2", target)
      .replace(/\$\{\d+:([^}]+)\}/g, "$1");
    const body = render(template.body);
    fs.writeFileSync(config, body);
    const invoke = (status: number, ...args: string[]) => {
      const result = spawnSync(process.execPath, [cli, "apply", ...args], { cwd, env, encoding: "utf8", timeout: 15000 });
      expect(result.status, result.stdout + result.stderr).toBe(status);
      expect(fs.readFileSync(command, "utf8")).toBe("Original command marker");
      return result.stdout + result.stderr;
    };
    const skill = path.join(cwd, folder, "skills/jue-sample/SKILL.md");
    invoke(3, "--check");
    expect(fs.existsSync(skill)).toBe(false);
    invoke(0);
    expect(fs.readdirSync(path.dirname(command))).toEqual(["keep.md"]);
    expect(fs.readFileSync(skill, "utf8")).toContain("jue-sample-v1");
    fs.writeFileSync(config, body.replace("jue-sample-v1", "jue-sample-v2"));
    invoke(3, "--check");
    invoke(0);
    invoke(0, "--check");
    expect(fs.readFileSync(skill, "utf8")).toContain("jue-sample-v2");
    expect(fs.existsSync(path.join(cwd, folder === ".agents" ? ".claude" : ".agents", "skills"))).toBe(false);

    const mcp = snippets["MCP Server Config"];
    expect(mcp.prefix).toBe("ai-mcp");
    const connection = render(mcp.body);
    const file = path.join(cwd, ".mcp.json");
    const previous = { keep: { command: "local-marker" } };
    const original = JSON.stringify({ mcpServers: previous });
    fs.writeFileSync(file, original);
    const combined = body.replace("  skills:", connection + "\n  skills:").replace("jue-sample-v1", "jue-sample-v2");
    if (target === "codex") {
      fs.writeFileSync(config, combined);
      expect(invoke(0, "--check")).toMatch(/capability=mcp level=degraded/);
      invoke(0);
      expect(fs.readFileSync(file, "utf8")).toBe(original);
      expect(fs.existsSync(path.join(cwd, ".codex/config.toml"))).toBe(false);
    } else {
      for (const site of ["handbook", "updated"]) {
        fs.writeFileSync(config, combined.replace("handbook.example", site + ".example"));
        const before = fs.readFileSync(file, "utf8");
        expect(invoke(3, "--check")).toContain(".mcp.json");
        expect(fs.readFileSync(file, "utf8")).toBe(before);
        invoke(0);
        invoke(0, "--check");
        expect(JSON.parse(fs.readFileSync(file, "utf8")).mcpServers).toEqual({
          ...previous,
          "jue-handbook": { type: "http", url: `https://${site}.example.invalid/mcp` },
        });
      }
    }
    expect(fs.readFileSync(skill, "utf8")).toContain("jue-sample-v2");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}, 60000);
