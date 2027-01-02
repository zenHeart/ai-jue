import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { projectRuntime, userRuntime } from "../src/paths";
import { activeAgent, discoverAssets } from "../src/discovery";
import { applyChangesOrThrow } from "ai-jue-core";
import { ownership } from "../src/ownership";
import { filesAt, planFiles } from "../src/personal-sync/skills";
import { installCommand } from "../src/personal-sync/tools";
import { mergeConfigWithLayeredContext } from "../src/merge";
import { parseMarkdownWithFrontmatter } from "../src/capability-source/builtin-loaders";

let home: string, project: string;
const cli = path.resolve(__dirname, "../dist/cli.js");
function write(name: string, body: string) {
  fs.mkdirSync(path.dirname(name), { recursive: true });
  fs.writeFileSync(name, body);
}
function invoke(args: string[], expected = 0, includeWarnings = false) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: project, encoding: "utf8", timeout: 15000,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home, AI_JUE_DISABLE_AUTO_INSTALL: "1" },
  });
  expect(result.status, result.stdout + result.stderr).toBe(expected);
  return expected === 0 && !includeWarnings ? result.stdout : result.stdout + result.stderr;
}
function codex(name: string, cwd: string, id = name) {
  write(path.join(home, ".codex/sessions/2026/12/15", name + ".jsonl"), [
    { type: "session_meta", payload: { cwd, id } },
    { type: "response_item", payload: { role: "user", content: [{ type: "input_text", text: "Run integration tests PRIVATE" }] } },
    { type: "event_msg", payload: { type: "user_message", message: "Run integration tests PRIVATE" } },
    { type: "event_msg", payload: { type: "user_message", message: "# AGENTS.md review the diff from jue apply --dry-run" } },
  ].map(row => JSON.stringify(row)).join("\n"));
}
const inspect = () => discoverAssets(project, home, { CODEX_THREAD_ID: "private" }, undefined, true);
beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue discover ")));
  project = path.join(home, "project");
  fs.mkdirSync(project);
});
afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

describe("project input discovery", () => {
  const apply = ["apply", "--adapter", "claude", "--adapter", "codex"];
  it.each([["--dry-run"], ["--check"], [""]])("stops before target comparison or writes (%s)", flag => {
    const args = flag ? [...apply, flag] : apply;
    expect(invoke(args, 1)).toContain("jue.config.js");
    const file = path.join(project, "jue.config.json");
    const body = JSON.stringify({ presets: ["private-marker"] });
    write(file, body);
    const output = invoke(args, 1);
    expect(output).toContain("jue.config.json");
    expect(output).toContain("jue.config.js");
    expect(output).not.toContain("private-marker");
    expect(fs.readdirSync(project)).toEqual(["jue.config.json"]);
    expect(fs.readFileSync(file, "utf8")).toBe(body);
  });

  it("checks the selected directory and gives the supported config precedence", () => {
    const source = path.join(home, "source");
    const args = [...apply, "--config", source];
    write(path.join(source, "AGENTS.md"), "Team instructions");
    write(path.join(source, "jue.config.yaml"), "presets: []");
    expect(invoke(args, 1)).toContain("jue.config.js");
    expect(fs.readdirSync(project)).toEqual([]);
    write(path.join(source, "jue.config.js"), "module.exports = { context: { global: 'Preset instructions' } };");
    invoke(args);
    for (const name of ["AGENTS.md", "CLAUDE.md"]) {
      const body = fs.readFileSync(path.join(project, name), "utf8");
      expect(body).toContain("Team instructions");
      expect(body).toContain("Preset instructions");
    }
    invoke([...args, "--check"]);
  });

  it("uses authored project assets without requiring a configuration file", () => {
    write(path.join(project, ".agents/rules/paths.md"), "Check project paths");
    invoke(["apply", "--adapter", "claude"]);
    expect(fs.readFileSync(path.join(project, ".claude/rules/paths.md"), "utf8")).toContain("Check project paths");
  });
});

describe("explicit whole-project sources", () => {
  const init = ["init", "--from", "claude", "--adapter", "codex", "--yes"];
  const direct = ["apply", "--from", "claude", "--adapter", "codex"];
  const marker = "Review original instructions.";
  it.each(["init", "apply"])("rejects missing or ambiguous %s sources before using defaults", command => {
    const flags = command === "init" ? ["--yes"] : ["--adapter", "codex"];
    write(path.join(project, "CLAUDE.md"), marker);
    for (const args of [["--from"], ["--from=  "], ["--from", "claude", "--from", "codex"]]) {
      expect(invoke([command, ...args, ...flags], 1)).toContain("--from claude");
      expect(fs.readdirSync(project)).toEqual(["CLAUDE.md"]);
    }
  }, 30000);
  it.each([
    ["named", init],
    ["detected", ["init", "--yes"]],
  ] as const)("leaves no config or partial capture after a first-run conflict (%s)", (_, args) => {
    const target = path.join(project, "AGENTS.md");
    write(target, "Original project instructions");
    write(path.join(project, "CLAUDE.md"), marker);
    write(path.join(project, ".claude/rules/check.md"), "Check the projected skill paths.");
    expect(invoke([...args, "--dry-run"], 0, true)).toContain("conflicts: AGENTS.md");
    expect(fs.existsSync(path.join(project, "jue.config.js"))).toBe(false);
    expect(invoke([...args], 1)).toContain("AGENTS.md");
    expect(fs.readFileSync(target, "utf8")).toBe("Original project instructions");
    expect(fs.existsSync(path.join(project, "jue.config.js"))).toBe(false);
    expect(fs.existsSync(path.join(project, ".agents"))).toBe(false);
    write(target, marker);
    invoke([...args]);
    expect(fs.existsSync(path.join(project, "jue.config.js"))).toBe(true);
    expect(fs.readFileSync(path.join(project, ".agents/rules/check.md"), "utf8")).toContain("Check the projected skill paths.");
  }, 30000);
  it.skipIf(process.platform === "win32")("preserves a dangling config link on first capture", () => {
    const config = path.join(project, "jue.config.js");
    const outside = path.join(home, "missing.js");
    fs.symlinkSync(outside, config);
    write(path.join(project, "CLAUDE.md"), marker);
    expect(invoke(init, 1)).toContain("jue.config.js");
    expect(fs.readlinkSync(config)).toBe(outside);
    expect(fs.existsSync(outside)).toBe(false);
    expect(fs.existsSync(path.join(project, "AGENTS.md"))).toBe(false);
  });
  it.each([
    ["config", "apply --adapter codex --config="],
    ["config", "apply --adapter codex --config first --config second"],
    ["artifact", "apply --adapter codex --artifact="],
    ["scope", "apply --adapter codex --scope user --scope project"],
    ["adapter", "apply --adapter codex --adapter"],
    ["adapter", "apply --adapter=,"],
    ["skill", "apply --adapter codex --skill="],
    ["destination", "init --from claude --skill demo --destination user --destination project"],
    ["adapter", "inspect --assets --adapter claude --adapter codex"],
    ["publish", "apply --sync --publish="],
    ["adapter", "init --from claude --yes --adapter="],
    ["adapter", "init --from claude --yes --adapter"],
    ["config", "inspect --diagnostics --config="],
    ["extension", "inspect --extension="],
  ])("rejects ambiguous %s before reading defaults in %s", (option, command) => {
    write(path.join(project, "jue.config.js"),
      'require("fs").writeFileSync("evaluated", "unexpected");module.exports={extensions:["ai-jue-adapter-codex"]}');
    write(path.join(project, "CLAUDE.md"), marker);
    expect(invoke(command.split(" "), 1)).toContain(option);
    expect(fs.readdirSync(project).sort()).toEqual(["CLAUDE.md", "jue.config.js"]);
  });

  it("checks actual content before reporting convergence", () => {
    write(path.join(project, "CLAUDE.md"), marker);
    expect(invoke([...direct, "--dry-run"])).toContain("AGENTS.md");
    invoke([...direct, "--check"], 3);
    expect(invoke([...direct, "--dry-run", "--check"], 3)).toContain("AGENTS.md");
    expect(invoke([...direct, "--check", "--dry-run"], 3)).toContain("AGENTS.md");
    expect(fs.readdirSync(project)).toEqual(["CLAUDE.md"]);
    invoke(direct);
    expect(fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")).toContain(marker);
    invoke([...direct, "--check"]);
    invoke([...direct, "--dry-run", "--check"]);
    expect(fs.readFileSync(path.join(project, "CLAUDE.md"), "utf8")).toBe(marker);
  }, 30000);
  it("distinguishes identical files from an empty source and preserves project edits", () => {
    write(path.join(project, "CLAUDE.md"), marker);
    expect(invoke([...init, "--dry-run"])).toContain("AGENTS.md");
    expect(fs.readdirSync(project)).toEqual(["CLAUDE.md"]);
    invoke(init);
    const target = path.join(project, "AGENTS.md");
    expect(fs.readFileSync(target, "utf8")).toBe(marker);
    expect(invoke(init)).toContain("already match");
    write(target, "Local notes");
    invoke(init, 1);
    expect(fs.readFileSync(target, "utf8")).toBe("Local notes");
  }, 30000);
  it("rejects explicitly empty reads before config or target writes and allows plain init", () => {
    for (const args of [init, [...init, "--dry-run"], direct, [...direct, "--check"], [...direct, "--dry-run"]]) {
      const error = invoke(args, 1);
      expect(error).toContain("jue inspect --assets");
      expect(error).not.toContain("at runInitFlow");
    }
    expect(fs.readdirSync(project)).toEqual([]);
    write(path.join(project, "CLAUDE.md"), "   ");
    expect(invoke(init, 1)).toContain("jue inspect --assets");
    expect(fs.readdirSync(project)).toEqual(["CLAUDE.md"]);
    fs.unlinkSync(path.join(project, "CLAUDE.md"));
    invoke(["init", "--yes"]);
    expect(fs.existsSync(path.join(project, "jue.config.js"))).toBe(true);
  }, 30000);
});

describe("runtime separation", () => {
  it("protects custom host inventory roots without weakening existing runtime separation", () => {
    const composition = [{
      packageName: "neutral-adapter", autoInstall: false, inventoryId: "neutral",
      aliases: ["neutral"], discovery: [".neutral"], inventoryDiscovery: [".neutral"],
      skillRoots: [{ project: "neutral-assets/skills", user: "neutral-home/skills" }],
    }];
    expect(() => projectRuntime(project, ".neutral/runtime", home, composition)).toThrow(/protected/);
    expect(() => projectRuntime(project, "neutral-assets/runtime", home, composition)).toThrow(/protected/);
    expect(() => userRuntime(home, path.join(home, "neutral-home/runtime"), composition)).toThrow(/protected/);
    expect(() => ownership(project, "project", {
      home, runtimeDir: "neutral-assets/runtime", source: project, composition,
    })).toThrow(/protected/);
    expect(() => projectRuntime(project, ".claude/runtime", home, composition)).toThrow(/protected/);
    expect(projectRuntime(project, "isolated-runtime", home, composition)).toBe(path.join(project, "isolated-runtime"));
    expect(fs.existsSync(path.join(project, "neutral-assets"))).toBe(false);
    expect(fs.existsSync(path.join(home, "neutral-home"))).toBe(false);
  });
  it("blocks nested or aliased native paths before creation", () => {
    for (const dir of ["a/.git/data", ".AGENTS/work", "data/.claude", "sandbox/node_modules/store"]) {
      expect(() => projectRuntime(project, dir, home)).toThrow(/protected/);
      expect(() => userRuntime(home, path.join(project, dir))).toThrow(/protected/);
    }
    fs.symlinkSync(home, path.join(project, "alias"), "junction");
    expect(() => projectRuntime(project, "alias/work", home)).toThrow(/symlink/);
    expect(userRuntime(home, path.join(home, "personal"))).toBe(path.join(home, "personal"));
    expect(() => userRuntime(home, "relative")).toThrow(/absolute/);
  });
  it("rejects an occupied runtime without enrolling historical files", () => {
    write(path.join(project, "jue.config.js"), 'module.exports={runtimeDir:".ai",skills:{demo:{prompt:"new"}}}');
    const original = path.join(project, ".ai/skills/old/SKILL.md");
    write(original, "keep");
    invoke(["apply", "--adapter", "codex"], 1);
    expect(fs.readFileSync(original, "utf8")).toBe("keep");
    expect(fs.existsSync(path.join(project, ".agents"))).toBe(false);
  });
  it("refuses implicit host adapters during frozen generation", () => {
    invoke(["apply", "--frozen", "--adapter", "claude"], 1);
    expect(fs.readdirSync(project)).toEqual([]);
  });
});

describe("local discovery", () => {
  it("honors a replacement inventory composition without importing adapters", () => {
    const profiles = [{
      inventoryId: "neutral",
      aliases: ["neutral-client"],
      inventoryDiscovery: [".neutral"],
      skillRoots: [{ project: ".neutral/skills", user: ".neutral/skills" }],
    }];
    write(path.join(project, ".neutral/skills/fixture/SKILL.md"), "neutral");
    write(path.join(project, ".grok/skills/excluded/SKILL.md"), "excluded");
    write(path.join(home, ".claude/skills/excluded/SKILL.md"), "excluded");
    const report = discoverAssets(project, home, {}, "neutral-client", false, profiles);
    expect(report).toMatchObject({
      active: "neutral", project: ["neutral"], user: [],
      skills: [{ name: "fixture", locations: [".neutral/skills"] }],
    });
    expect(report.skills).toHaveLength(1);
    expect(activeAgent(["neutral"], { CODEX_THREAD_ID: "1" }, undefined, profiles)).toBe("neutral");
    expect(() => activeAgent([], {}, "grok", profiles)).toThrow("Unknown built-in Agent");
    expect(discoverAssets(project, home, {}, undefined, false, []).skills).toEqual([]);
  });

  it("applies selected base skills to distinct declared Adapters in one batch", () => {
    const args = ["apply", "--base-skills", "--adapter", "claude", "--adapter", "codex", "--scope", "user"];
    const claude = path.join(home, ".claude/skills/jue/SKILL.md");
    const codex = path.join(home, ".agents/skills/jue/SKILL.md");
    invoke([...args, "--dry-run"]);
    expect(fs.existsSync(claude)).toBe(false);
    expect(fs.existsSync(codex)).toBe(false);
    invoke(args);
    expect(fs.readFileSync(claude, "utf8")).toContain("name: jue");
    expect(fs.readFileSync(codex, "utf8")).toContain("name: jue");
    const before = [fs.statSync(claude).mtimeMs, fs.statSync(codex).mtimeMs];
    invoke([...args, "--check"]);
    expect([fs.statSync(claude).mtimeMs, fs.statSync(codex).mtimeMs]).toEqual(before);
    expect(fs.existsSync(path.join(home, "AGENTS.md"))).toBe(false);
  }, 30000);

  it("rejects a missing selected Adapter without projecting another target", () => {
    const args = ["apply", "--base-skills", "--adapter", "claude", "--adapter", "missing-test-adapter", "--scope", "user"];
    invoke([...args, "--dry-run"], 1);
    invoke(args, 1);
    expect(fs.existsSync(path.join(home, ".claude/skills/jue/SKILL.md"))).toBe(false);
    expect(fs.existsSync(path.join(home, ".agents"))).toBe(false);
  });

  it("applies Grok skills with attachments without copying project instructions", () => {
    write(path.join(project, "AGENTS.md"), "project instructions");
    write(path.join(project, ".agents/skills/review/SKILL.md"), "---\nname: review\ndescription: Read the attached checklist\n---\nRead references/check.md");
    write(path.join(project, ".agents/skills/review/references/check.md"), "marker");
    invoke(["apply", "--adapter", "grok", "--scope", "user"]);
    expect(fs.readFileSync(path.join(home, ".agents/skills/review/references/check.md"), "utf8")).toBe("marker");
    expect(fs.existsSync(path.join(home, "AGENTS.md"))).toBe(false);
    expect(fs.existsSync(path.join(home, ".codex"))).toBe(false);
  });
  it("shares one skill across Grok Build and Codex while preserving native Grok originals", () => {
    write(path.join(home, ".grok/skills/jue/SKILL.md"), "private");
    invoke(["apply", "--base-skills", "--adapter", "grok", "--scope", "user"]);
    const name = path.join(home, ".agents/skills/jue/SKILL.md");
    const before = fs.statSync(name).mtimeMs;
    invoke(["apply", "--base-skills", "--adapter", "codex", "--adapter", "grok", "--scope", "user", "--check"]);
    expect(fs.statSync(name).mtimeMs).toBe(before);
    expect(fs.readFileSync(path.join(home, ".grok/skills/jue/SKILL.md"), "utf8")).toBe("private");
    expect(JSON.parse(invoke(["inspect", "--assets", "--adapter", "grok"]))).toMatchObject({
      active: "grok", skills: [{ name: "jue", sameName: true, locations: ["~/.agents/skills", "~/.grok/skills"] }],
    });
  }, 30000);
  it.each(["project", "user"])("retains Agy bundle contents in %s scope", scope => {
    const source = path.join(project, ".agents/skills/handoff");
    const target = scope === "user" ? path.join(home, ".gemini/config/skills") : path.join(project, ".claude/skills");
    const args = scope === "user" ? ["--adapter", "antigravity", "--scope", "user"] : ["--from", "antigravity", "--adapter", "claude"];
    write(path.join(source, "SKILL.md"), "---\nname: handoff\ndescription: Check attachments\nmetadata:\n  owner: team\n---\nRead references/team/check.md.");
    write(path.join(source, "references/team/check.md"), "reference");
    write(path.join(source, "scripts/check.js"), "module.exports = 'marker'");
    fs.mkdirSync(path.join(source, "assets/icons"), { recursive: true });
    fs.writeFileSync(path.join(source, "assets/icons/sample.bin"), Buffer.from([0, 255, 128]));
    write(path.join(target, "unrelated/SKILL.md"), "local");
    invoke(["apply", ...args, "--dry-run"]);
    expect(fs.existsSync(path.join(target, "handoff"))).toBe(false);
    invoke(["apply", ...args]);
    invoke(["apply", ...args, "--check"]);
    expect(fs.readFileSync(path.join(target, "handoff/SKILL.md"), "utf8")).toContain("owner: team");
    for (const file of ["references/team/check.md", "scripts/check.js", "assets/icons/sample.bin"]) {
      expect(fs.readFileSync(path.join(target, "handoff", file))).toEqual(fs.readFileSync(path.join(source, file)));
    }
    expect(fs.readFileSync(path.join(target, "unrelated/SKILL.md"), "utf8")).toBe("local");
  });
  it("checks fixtures through the selected Extension's alias", () => {
    write(path.join(project, "fixtures/team/AGENTS.md"), "Use project instructions.");
    const result = invoke(["inspect", "--extension", "ai-jue-adapter-antigravity", "--fixtures", "fixtures", "--adapter", "agy"]);
    expect(JSON.parse(result)).toEqual([{ name: "team", ok: true }]);
  });
  it("discovers each physical skill root once, excluding legacy and runtime copies", () => {
    for (const root of [".agents", ".grok", ".claude", ".ai", ".ai-jue/.ai"]) {
      write(path.join(project, root, "skills/review/SKILL.md"), "PRIVATE");
    }
    write(path.join(home, ".gemini/config/skills/review/SKILL.md"), "PRIVATE");
    const report = discoverAssets(project, home, {});
    expect(report.skills).toHaveLength(1);
    expect(report.skills[0].locations.sort()).toEqual([
      ".agents/skills", ".claude/skills", ".grok/skills", "~/.gemini/config/skills",
    ]);
    expect(report.destination).toBe(".agents/skills/");
  });
  it.each([["agy", "antigravity"], ["CLAUDE-CODE", "claude"]])("uses %s for read-only inventory", (alias, active) => {
    write(path.join(project, "jue.config.js"), 'require("fs").writeFileSync("executed", "unexpected")');
    for (const dir of [path.join(project, ".agents"), path.join(project, ".claude"), path.join(home, ".gemini/config")]) {
      write(path.join(dir, "skills/handoff/SKILL.md"), "PRIVATE");
    }
    const inventory = (name: string) => invoke(["inspect", "--assets", "--adapter", name]);
    const report = inventory(alias);
    expect(report).toEqual(inventory(active));
    expect(report).not.toContain("PRIVATE");
    expect(JSON.parse(report)).toMatchObject({ active, skills: [{ name: "handoff", sameName: true }] });
    expect(JSON.parse(report).compatibility).not.toContain(active);
    expect(fs.existsSync(path.join(project, "executed"))).toBe(false);
    expect(() => activeAgent([], {}, "unknown")).toThrow("Unknown built-in Agent");
  });
  it("recognizes inventory-only markers without opening their contents", () => {
    write(path.join(home, ".claude.json"), "PRIVATE");
    const report = discoverAssets(project, home, {});
    expect(report.active).toBeUndefined();
    expect(report.compatibility).toEqual(["claude"]);
    expect(JSON.stringify(report)).not.toContain("PRIVATE");
  });
  it("distinguishes environment from installation and never evaluates project config", () => {
    write(path.join(project, "jue.config.js"), 'throw Error("unexpected execution")');
    write(path.join(home, ".claude.json"), "PRIVATE");
    write(path.join(home, ".claude/skills/review/SKILL.md"), "PRIVATE");
    write(path.join(project, ".agents/skills/review/SKILL.md"), "PRIVATE");
    codex("one", project);
    const report = invoke(["inspect", "--assets", "--adapter", "codex"]);
    expect(report).not.toContain("PRIVATE");
    expect(JSON.parse(report)).toMatchObject({ active: "codex", compatibility: ["claude"], skills: [{ sameName: true }] });
    expect(JSON.parse(report)).not.toHaveProperty("sessions");
    expect(activeAgent([], { CODEX_THREAD_ID: "1", CLAUDECODE: "1" })).toBeUndefined();
    expect(activeAgent(["claude"], { CODEX_THREAD_ID: "1" })).toBe("codex");
  });
  it("counts distinct project sessions before home, excluding siblings and nested repos", () => {
    for (const id of ["a", "b"]) {
      write(path.join(home, ".claude/projects/x", id + ".jsonl"), JSON.stringify({
        type: "user", sessionId: id, cwd: home, message: { role: "user", content: "review the diff from jue apply --dry-run PRIVATE" },
      }));
    }
    write(path.join(project, "nested/.git"), "gitdir: fixture");
    codex("other", project + "-sibling");
    codex("nested", path.join(project, "nested"));
    expect(inspect()).toMatchObject({ destination: "~/.agents/skills/", sessions: { scope: "user", candidates: [{ topic: "code-review", sessions: 2 }] } });
    codex("one", project);
    codex("copy", project, "one");
    expect(inspect().sessions).toMatchObject({ scope: "project", matched: 1, candidates: [] });
    codex("two", path.join(project, "src"));
    expect(inspect().sessions?.candidates).toEqual([{ topic: "test-regression", sessions: 2 }]);
    expect(JSON.stringify(inspect())).not.toMatch(/PRIVATE|jue discover|thread|jsonl/);
  });
  it("caps history reads and marks incomplete results", () => {
    for (let i = 0; i < 68; i++) codex(String(i), project);
    write(path.join(home, ".codex/sessions/2026/12/15/z.jsonl"), "{".repeat(100000));
    const evidence = inspect().sessions!;
    expect(evidence.scanned).toBe(64);
    expect(evidence.bytesRead).toBeLessThanOrEqual(64 * 65536);
    expect(evidence.partial).toBe(true);
  });
  it("selects only known package-manager commands", () => {
    expect(installCommand("git", "win32", () => true)).toContain("Git.Git");
    expect(installCommand("gh", "darwin", () => true)).toEqual(["brew", "install", "gh"]);
    expect(installCommand("git", "linux", name => name === "apt-get")).toEqual(["apt-get", "install", "-y", "git"]);
    expect(installCommand("gh", "linux", () => false)).toBeUndefined();
  });
});

describe("selected skill lifecycle", () => {
  it("keeps shared files neutral and initializes only explicitly selected targets", () => {
    write(path.join(project, "AGENTS.md"), "Original instructions");
    write(path.join(project, ".agents/skills/demo/SKILL.md"), "Original skill");
    expect(inspect().project).toEqual([]);
    invoke(["init", "--adapter", "claude", "--dry-run"]);
    expect(fs.existsSync(path.join(project, "jue.config.js"))).toBe(false);
    expect(fs.readFileSync(path.join(project, "AGENTS.md"), "utf8")).toBe("Original instructions");
    expect(fs.readFileSync(path.join(project, ".agents/skills/demo/SKILL.md"), "utf8")).toBe("Original skill");
  });
  it.each(["user", "project"] as const)("archives unchanged 3.1 starter references in %s scope", scope => {
    const root = scope === "user" ? home : project;
    const dir = ".agents/skills/jue";
    write(path.join(project, "jue.config.js"), 'module.exports = { presets: ["base"] };');
    const store = ownership(root, scope, { home, source: project, basePreset: true });
    const args = ["apply", "--skill", "jue", "--adapter", "codex", "--scope", scope];
    // Build a legacy receipt directly. Applying today would enroll a modern consumer.
    const legacy = filesAt(path.resolve(__dirname, "../../jue-preset-base"), "skills/jue");
    const old = new Map(["extract", "preset", "reuse", "sync"].map(name =>
      [`references/${name}.en.md`, Buffer.from("old " + name)] as const));
    const additions = planFiles(dir, new Map(), new Map([...legacy, ...old])).map(change => ({ ...change, scope }));
    const receipt = store.plan(dir, additions, false)!;
    applyChangesOrThrow(root, additions);
    applyChangesOrThrow(store.runtime, [receipt]);
    const file = path.join(root, dir, "references/reuse.en.md");
    const backups = path.join(store.runtime, "backups/starter");
    write(file, "local edit");
    invoke(args, 1);
    expect(fs.readFileSync(file, "utf8")).toBe("local edit");
    write(file, "old reuse");
    const preview = invoke([...args, "--dry-run"]);
    expect(preview).toContain("references/reuse.en.md");
    invoke([...args, "--check"], 3);
    expect(fs.existsSync(backups)).toBe(false);
    const dest = preview.match(/backups\/starter\/[a-f0-9]+\/references\/reuse\.en\.md/)![0];
    const occupied = path.join(store.runtime, dest);
    write(occupied, "keep this backup");
    invoke(args, 1);
    expect(fs.readFileSync(occupied, "utf8")).toBe("keep this backup");
    expect(fs.readFileSync(file, "utf8")).toBe("old reuse");
    fs.unlinkSync(occupied);
    invoke(args);
    const folders = fs.readdirSync(backups);
    expect(folders).toHaveLength(1);
    for (const [name, bytes] of old) {
      expect(fs.readFileSync(path.join(backups, folders[0], name))).toEqual(bytes);
      expect(fs.existsSync(path.join(root, dir, name))).toBe(false);
    }
    invoke([...args, "--check"]);
    invoke(args);
    expect(fs.readdirSync(backups)).toEqual(folders);
  }, 30000);
  it("isolates starter installation from project configuration and other user files", () => {
    write(path.join(project, "jue.config.js"), 'throw Error("unexpected execution")');
    const unrelated = path.join(home, ".agents/skills/private/SKILL.md");
    write(unrelated, "unchanged");
    const args = ["apply", "--base-skills", "--adapter", "codex", "--scope", "user"];
    invoke([...args, "--dry-run"]);
    expect(fs.readdirSync(path.dirname(path.dirname(unrelated)))).toEqual(["private"]);
    invoke(args);
    invoke([...args, "--check"]);
    const references = "skills/jue/references";
    const source = path.resolve(__dirname, "../../jue-preset-base", references);
    const installed = path.join(home, ".agents", references);
    for (const file of fs.readdirSync(source, { recursive: true, encoding: "utf8" })) {
      const original = path.join(source, file);
      if (fs.statSync(original).isFile()) {
        expect(fs.readFileSync(path.join(installed, file))).toEqual(fs.readFileSync(original));
      }
    }
    const attachment = path.join(installed, "reuse.md");
    write(attachment, "local notes");
    invoke([...args, "--check"], 1);
    expect(fs.readFileSync(attachment, "utf8")).toBe("local notes");
    expect(fs.readFileSync(unrelated, "utf8")).toBe("unchanged");
    expect(fs.readdirSync(project)).toEqual(["jue.config.js"]);
  }, 30000);
  it("captures a personal source, preserves attachments and refuses partial overwrites", () => {
    const source = path.join(project, ".claude/skills/review");
    write(path.join(source, "SKILL.md"), "---\nname: review\ndescription: Read the attached checklist\n---\nRead references/check.md");
    write(path.join(source, "references/check.md"), "receipt");
    const capture = ["init", "--from", "claude", "--skill", "review", "--destination", "user"];
    invoke([...capture, "--dry-run"]);
    const library = path.join(home, ".agents");
    expect(fs.existsSync(library)).toBe(false);
    invoke(capture);
    write(path.join(home, "ai.config.js"), 'throw Error("legacy config executed")');
    const args = ["apply", "--skill", "review", "--config", home, "--adapter", "codex"];
    invoke(args);
    const dest = path.join(project, ".agents/skills/review/references/check.md");
    expect(fs.readFileSync(dest, "utf8")).toBe("receipt");
    write(dest, "local edits");
    invoke(args, 1);
    expect(fs.readFileSync(dest, "utf8")).toBe("local edits");
  }, 30000);
  it("keeps original project instructions outside the managed block and projects them once elsewhere", () => {
    const file = path.join(project, "AGENTS.md");
    const original = "Local instructions\r\n";
    write(file, original);
    const args = ["apply", "--adapter", "codex"];
    invoke(args);
    expect(fs.readFileSync(file, "utf8")).toBe(original);
    write(path.join(project, "jue.config.js"), 'module.exports={context:{global:"Team instructions"}}');
    invoke(args);
    invoke([...args, "--check"]);
    invoke(["apply", "--adapter", "claude"]);
    for (const source of [file, path.join(project, "CLAUDE.md")]) {
      const text = fs.readFileSync(source, "utf8");
      expect(text.match(/Local instructions/g)).toHaveLength(1);
      expect(text.match(/Team instructions/g)).toHaveLength(1);
    }
    expect(fs.readFileSync(file, "utf8").startsWith(original)).toBe(true);
  }, 30000);
  it.each(["codex", "antigravity", "openclaw"])("clears only stale project instructions for %s", adapter => {
    const file = path.join(project, "AGENTS.md");
    const before = "Local instructions\r\n\r\n";
    const after = "\n\nKeep this too.\n";
    const managed = "<!-- AI-JUE:START -->\nStale\n<!-- AI-JUE:END -->";
    write(file, before + managed + after);
    write(path.join(project, "jue.config.js"), "module.exports={}");
    const args = ["apply", "--adapter", adapter];
    invoke([...args, "--check"], 3);
    invoke([...args, "--dry-run"]);
    expect(fs.readFileSync(file, "utf8")).toBe(before + managed + after);
    invoke(args);
    expect(fs.readFileSync(file, "utf8")).toBe(before + after);
    invoke([...args, "--check"]);
    write(file, managed);
    invoke(args);
    expect(fs.readFileSync(file, "utf8")).toBe("");
    invoke([...args, "--check"]);
  }, 30000);
  it("protects captured Agy skills when a preset command maps to the same file", () => {
    const source = path.join(project, ".claude/skills/review/SKILL.md");
    const captured = path.join(project, ".agents/skills/review/SKILL.md");
    const command = path.join(project, ".agents/skills/handoff/SKILL.md");
    write(source, "---\nname: review\ndescription: Check the team marker\n---\nRead the team marker.");
    write(path.join(project, ".claude/commands/handoff.md"), "Report the handoff marker.");
    invoke(["init", "--from", "claude", "--adapter", "antigravity", "--yes"]);
    const before = fs.readFileSync(captured);
    const args = ["apply", "--adapter", "antigravity"];
    for (const flags of [["--dry-run"], []]) {
      expect(invoke([...args, ...flags], 1)).toMatch(/review.*conflicts with a skill/);
      expect(fs.readFileSync(captured)).toEqual(before);
      expect(fs.existsSync(command)).toBe(false);
    }
    const config = path.join(project, "jue.config.js");
    const { presets, ...settings } = require(config);
    expect(presets).toEqual(["base"]);
    write(config, "module.exports = " + JSON.stringify(settings));
    invoke([...args, "--dry-run"]);
    invoke(args);
    invoke([...args, "--check"]);
    expect(fs.readFileSync(captured)).toEqual(before);
    expect(fs.readFileSync(command, "utf8")).toContain("Report the handoff marker.");
  }, 30000);
  it("keeps dotted IDs independent through Claude capture and WorkBuddy application", () => {
    const targets = { rules: ".codebuddy", commands: ".workbuddy", agents: ".workbuddy" };
    const bodies = { method: "保留原文", "method.en": "別の手順", "method.v2": "خطوات" };
    for (const section of Object.keys(targets)) {
      for (const [id, body] of Object.entries(bodies)) {
        write(path.join(project, ".claude", section, id + ".md"), body);
      }
    }
    invoke(["init", "--from", "claude", "--adapter", "workbuddy", "--yes"]);
    const args = ["apply", "--adapter", "workbuddy"];
    invoke(args);
    invoke([...args, "--check"]);
    for (const [section, target] of Object.entries(targets)) {
      for (const [id, body] of Object.entries(bodies)) {
        for (const root of [".claude", ".agents", target]) {
          const file = path.join(project, root, section, id + ".md");
          const raw = fs.readFileSync(file, "utf8");
          expect(parseMarkdownWithFrontmatter(raw).content.trim(), file).toBe(body);
        }
      }
    }
  }, 30000);

  it("captures Claude rule scope and stops on a metadata-only change before writing other assets", () => {
    const rule = path.join(project, ".claude/rules/evidence.md");
    const captured = path.join(project, ".agents/rules/evidence.md");
    const args = ["init", "--from", "claude", "--adapter", "workbuddy", "--yes"];
    const body = "---\npaths: ['src/**']\nfiles: [receipt.md]\n---\nCheck the receipt.";
    write(rule, body);
    invoke(args);
    const previous = fs.readFileSync(captured, "utf8");
    expect(previous).toContain("globs:");
    expect(previous).toContain("receipt.md");
    invoke(["apply", "--adapter", "workbuddy"]);
    const target = fs.readFileSync(path.join(project, ".codebuddy/rules/evidence.md"), "utf8");
    expect(target).toContain("paths:");
    expect(target).toContain("src/**");
    expect(target).toContain("receipt.md");

    write(rule, body.replace("receipt.md", "other.md"));
    write(path.join(project, ".claude/commands/record.md"), "Record marker");
    expect(invoke(args, 1)).toContain(".agents/rules/evidence.md");
    expect(fs.readFileSync(captured, "utf8")).toBe(previous);
    expect(fs.existsSync(path.join(project, ".agents/commands/record.md"))).toBe(false);
  }, 30000);
  it("keeps Skill attachments through capture and project reapplication", () => {
    const source = path.join(project, ".claude/skills/handoff");
    const captured = path.join(project, ".agents/skills/handoff");
    const target = path.join(project, ".workbuddy/skills/handoff");
    write(path.join(source, "SKILL.md"), "---\nname: handoff\ndescription: Inspect the archive\n---\nRead source.tgz.");
    const files = {
      "package.json": Buffer.from('{"type":"module"}\n'),
      "SKILL.fr.md": Buffer.from("À conserver\r\n"),
      "source.tgz": Buffer.from([31, 139, 8, 255]),
    };
    for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(source, name), bytes);
    invoke(["init", "--from", "claude", "--adapter", "workbuddy", "--yes"]);
    const args = ["apply", "--adapter", "workbuddy"];
    invoke([...args, "--dry-run"]);
    expect(fs.existsSync(target)).toBe(false);
    invoke(args);
    invoke([...args, "--check"]);
    for (const dir of [source, captured, target]) {
      for (const [name, bytes] of Object.entries(files)) {
        expect(fs.readFileSync(path.join(dir, name))).toEqual(bytes);
      }
    }
  }, 30000);
  it("reuses native files in place, preserving YAML order and binary attachments", () => {
    const dir = path.join(project, ".agents/skills/audit");
    const main = path.join(dir, "SKILL.md");
    const body = "---\ndescription: Check\nname: audit\n---\nVerify.\n";
    write(main, body);
    fs.writeFileSync(path.join(dir, "data.bin"), Buffer.from([255, 0, 1]));
    const before = fs.statSync(main).mtimeMs;
    invoke(["apply", "--adapter", "codex", "--skill", "audit"]);
    expect(fs.statSync(main).mtimeMs).toBe(before);
    expect(fs.readFileSync(main, "utf8")).toBe(body);
    invoke(["init", "--from", "codex", "--skill", "audit", "--destination", "user"]);
    expect(fs.readFileSync(path.join(home, ".agents/skills/audit/data.bin"))).toEqual(Buffer.from([255, 0, 1]));
  });
  it("updates only authenticated preset projections and rejects forged or locally edited copies", () => {
    const config = path.join(project, "jue.config.js");
    write(config, 'module.exports={presets:["sample"], runtimeDir:".state"}');
    const pkg = path.join(project, "node_modules/jue-preset-sample");
    write(path.join(pkg, "package.json"), '{"name":"jue-preset-sample","version":"1.0.0"}');
    const source = path.join(pkg, "skills/demo/SKILL.md");
    const target = path.join(project, ".agents/skills/demo/SKILL.md");
    const args = ["apply", "--adapter", "codex"];
    write(source, "First version");
    invoke([...args, "--dry-run"]);
    expect(fs.existsSync(path.join(project, ".state"))).toBe(false);
    invoke(args);
    write(source, "Second version");
    invoke(args);
    expect(fs.readFileSync(target, "utf8")).toContain("Second version");
    const original = fs.readFileSync(target);
    write(target, "Local edit");
    invoke(args, 1);
    expect(fs.readFileSync(target, "utf8")).toBe("Local edit");
    fs.writeFileSync(target, original);
    const dir = path.join(project, ".state/receipts");
    const receipt = path.join(dir, fs.readdirSync(dir)[0]);
    write(receipt, '{"data":"{}","mac":"forged"}');
    write(source, "Third version");
    invoke(args, 1);
    expect(fs.readFileSync(target)).toEqual(original);
    fs.unlinkSync(receipt);
    invoke(args, 1);
    expect(fs.readFileSync(target)).toEqual(original);
  }, 30000);
  it("does not adopt identical third-party files or overwrite a native source", () => {
    const config = path.join(project, "jue.config.js");
    const target = path.join(project, ".claude/skills/demo/SKILL.md");
    const original = "---\nname: demo\ndescription: Demo\n---\nOriginal";
    write(target, original);
    write(path.join(project, ".agents/skills/demo/SKILL.md"), original);
    invoke(["apply", "--adapter", "claude"]);
    expect(fs.existsSync(path.join(project, ".ai-jue"))).toBe(false);
    write(config, 'module.exports={skills:{demo:{prompt:"Different"}}}');
    for (const adapter of ["claude", "codex"]) invoke(["apply", "--adapter", adapter], 1);
    expect(fs.readFileSync(target, "utf8")).toBe(original);
  }, 30000);
  it("overrides a directory body through prompt and preserves its references", () => {
    const original = { skills: { review: { content: "first", references: { "read.md": "one" } } } };
    const next = mergeConfigWithLayeredContext(original, { skills: { review: { prompt: "second" } } });
    expect(next.skills?.review).toMatchObject({ content: "second", prompt: "second", references: { "read.md": "one" } });
    expect(() => mergeConfigWithLayeredContext({}, { skills: { a: { content: "a", prompt: "b" } } })).toThrow(/Conflicting/);
  });
});
