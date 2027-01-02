import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow, hashArtifactContent } from "ai-jue-core";
import { defineSharedConsumerSuite, sharedFixtureDigest } from "ai-jue-core/testkit";
import claudeExtension from "ai-jue-adapter-claude";
import { moveOutput } from "../src/output-move";
import { sharedAssets } from "../src/shared-assets";
import { jsonHash, ledger, outputId, type OutputPlan, type RecordEntry } from "../src/output-ownership";
import { moveSkill } from "../src/skill-move";
import { logger } from "../src/logger";
import { ownership, type Receipt } from "../src/ownership";
import { planFiles } from "../src/personal-sync/skills";

const { createSpawnTimingSummary } = require("../../../scripts/matrix-timing");
const childTiming = createSpawnTimingSummary();

let home: string, project: string;
const cli = path.resolve(__dirname, "../dist/cli.js");
const codex = path.resolve(__dirname, "../../ai-jue-adapter-codex");
const claude = path.resolve(__dirname, "../../ai-jue-adapter-claude");

function put(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-lifecycle-")));
  project = path.join(home, "project");
  fs.mkdirSync(project);
});
afterEach(() => fs.rmSync(home, { recursive: true, force: true }));
afterAll(() => childTiming.report("asset-lifecycle"));

function apply(code: number, ...args: string[]) {
  const phase = args.includes("--dry-run") ? "preview" : args.includes("--check") ? "check" : "apply";
  const result = childTiming.run(phase, process.execPath, [cli, "apply", ...args], {
    cwd: project, encoding: "utf8", timeout: 15000,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home,
      AI_JUE_DISABLE_AUTO_INSTALL: "1", AI_JUE_LANG: "en" },
  });
  const output = result.stdout + result.stderr;
  expect(result.status, output).toBe(code);
  return output;
}

function config(extensions: string[], names: string[] = []) {
  const skills = Object.fromEntries(names.map(name => [name, { name, description: "Lifecycle", prompt: name }]));
  put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({ extensions, skills }));
}

it.each(["project", "user"])("keeps old copies separate from drift in %s scope", scope => {
  const args = ["--adapter", "claude", "--scope", scope];
  const dir = path.join(scope === "user" ? home : project, ".claude/skills");
  const old = ".claude/skills/review.v1";
  config([claude], ["review.v1"]);
  apply(0, ...args);
  put(path.join(dir, "personal/SKILL.md"), "personal marker");
  config([claude], ["review.v2"]);
  expect(apply(0, ...args, "--dry-run")).toContain(old);
  expect(apply(3, ...args, "--check")).toContain(old);
  expect(fs.existsSync(path.join(dir, "review.v2"))).toBe(false);
  expect(apply(0, ...args)).toContain(old);
  expect(apply(0, ...args, "--skill", "review.v2", "--check")).not.toContain(old);
  put(path.join(dir, "review.v1/extra.txt"), "local marker");
  config([claude]);
  const report = apply(0, ...args, "--check");
  expect(report).toMatch(/review\.v1.*modified/);
  expect(report).toMatch(/review\.v2.*unchanged/);
  expect(report).not.toMatch(/personal|local marker/);
  apply(0, ...args);
  expect(fs.readFileSync(path.join(dir, "review.v1/extra.txt"), "utf8")).toBe("local marker");
  expect(fs.existsSync(path.join(dir, "review.v2/SKILL.md"))).toBe(true);
}, 30000);

function provider(name: string, version = "1.0.0") {
  const dir = path.join(project, "node_modules", name);
  put(path.join(dir, "package.json"), JSON.stringify({
    name, version, main: "index.js", peerDependencies: { "ai-jue-core": "^3.0.0" },
  }));
  put(path.join(dir, "index.js"), `
    const extension = require(${JSON.stringify(claude)}).default;
    const adapter = extension.adapters[0];
    exports.default = {...extension, adapters: [{...adapter, read(ctx) {
      return adapter.read({...ctx, artifactRoot: require('path').join(ctx.artifactRoot, '${name}')});
    }}]};
  `);
  const skill = path.join(project, name, ".claude/skills/example");
  put(path.join(skill, "SKILL.md"), "---\nname: example\ndescription: Lifecycle\n---\nSource marker\n");
  put(path.join(skill, "references/guide.md"), version);
  config([name, codex]);
}

it("accepts the same provider across selectors and upgrades, then protects local edits", () => {
  const args = ["--adapter", "codex", "--from"];
  provider("red-team");
  apply(0, ...args, "claude");
  provider("red-team", "1.0.1");
  apply(0, ...args, "claude-code", "--dry-run");
  apply(3, ...args, "red-team", "--check");
  apply(0, ...args, "red-team");
  apply(0, ...args, "claude-code", "--check");
  const guide = path.join(project, ".agents/skills/example/references/guide.md");
  expect(fs.readFileSync(guide, "utf8")).toBe("1.0.1");
  put(guide, "edited");
  apply(1, ...args, "claude");
  expect(fs.readFileSync(guide, "utf8")).toBe("edited");
}, 30000);

it("keeps the original provider when another package offers the same alias and bytes", () => {
  const args = ["--adapter", "codex", "--from", "claude"];
  provider("red-team");
  apply(0, ...args);
  provider("blue-team");
  apply(1, ...args, "--check");
  provider("blue-team", "1.0.2");
  for (const flags of [["--dry-run"], ["--check"], []]) {
    const output = apply(1, ...args, ...flags);
    expect(output).toContain(".agents/skills/example");
    expect(output).toContain("red-team");
    expect(output).toContain("blue-team");
  }
  expect(fs.readFileSync(path.join(project, ".agents/skills/example/references/guide.md"), "utf8")).toBe("1.0.0");
  provider("red-team");
  apply(0, ...args, "--check");
}, 30000);

it("stops the batch when one target has a different owner and another has pending files", () => {
  provider("red-team");
  apply(0, "--from", "claude", "--adapter", "codex");
  provider("blue-team", "2.0.0");
  config(["blue-team", codex, path.resolve(__dirname, "../../ai-jue-adapter-workbuddy")]);
  const args = ["--from", "claude", "--adapter", "workbuddy", "--adapter", "codex"];
  const receipts = path.join(project, ".ai-jue/receipts");
  const snapshot = () => fs.readdirSync(receipts).map(file => fs.readFileSync(path.join(receipts, file)));
  const before = snapshot();
  for (const flags of [["--dry-run"], [], ["--check"]]) {
    expect(apply(1, ...args, ...flags)).toContain("red-team");
    expect(fs.existsSync(path.join(project, ".workbuddy/skills/example"))).toBe(false);
    expect(snapshot()).toEqual(before);
  }
}, 30000);

it("requires a separate rebuild for a selector-only record", () => {
  provider("red-team");
  const dir = ".agents/skills/example";
  const store = ownership(project, "project", { home, source: project + "#claude" });
  const files = new Map([["SKILL.md", Buffer.from("Prior copy")]]);
  const changes = planFiles(dir, new Map(), files).map(change => ({ ...change, scope: "project" as const }));
  const receipt = store.plan(dir, changes, false)!;
  applyChangesOrThrow(project, changes);
  applyChangesOrThrow(store.runtime, [receipt]);
  expect(apply(1, "--adapter", "codex", "--from", "claude")).toContain("red-team");
  expect(fs.readFileSync(path.join(project, dir, "SKILL.md"), "utf8")).toBe("Prior copy");
}, 30000);

it("isolates two installations of the same package in user scope", () => {
  provider("red-team");
  const args = ["--adapter", "codex", "--scope", "user", "--from", "claude"];
  apply(0, ...args);
  fs.renameSync(path.join(project, "node_modules/red-team"), path.join(project, "other"));
  config(["./other", codex]);
  expect(apply(1, ...args)).toContain(".agents/skills/example");
}, 30000);

it("distinguishes command projections and shared skills from stale copies", () => {
  const agy = path.resolve(__dirname, "../../ai-jue-adapter-antigravity");
  const args = ["--adapter", "codex"];
  config([codex, agy], ["review"]);
  apply(0, ...args);
  put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: [codex, agy], commands: { handoff: { description: "Transfer", prompt: "Transfer marker" } },
  }));
  apply(0, ...args);
  const output = apply(0, ...args, "--check");
  expect(output).toContain(".agents/skills/review");
  expect(output).not.toContain("jue-command-handoff");
  expect(apply(0, "--adapter", "antigravity", "--dry-run")).toContain(".agents/skills/review");
}, 30000);

function preview(...args: string[]) {
  const output = apply(0, ...args, "--dry-run");
  const digest = output.match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
  expect(digest, output).toBeDefined();
  return ["--confirm-plan", digest!];
}

it.each(["project", "user"])("moves and restores only the confirmed %s bundle", scope => {
  const args = ["--scope", scope, "--adapter", "claude"];
  const retire = [...args, "--retire-skill", "review.v1"];
  const restore = [...args, "--restore-skill", "review.v1"];
  const dir = path.join(scope === "project" ? project : home, ".claude/skills");
  const old = path.join(dir, "review.v1");
  const attachment = path.join(old, "references/nested/check.md");
  put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: [claude], skills: { "review.v1": { name: "review.v1", description: "Old name",
      prompt: "Original", references: { "nested/check.md": "Retained bytes" } } },
  }));
  apply(0, ...args);
  apply(1, ...retire, "--dry-run");
  config([claude]);
  apply(1, ...retire, "--dry-run");
  config([claude], ["review.v2"]);
  apply(1, ...retire, "--dry-run");
  apply(0, ...args);
  const confirm = preview(...retire);
  expect(apply(3, ...retire, ...confirm, "--check")).toContain("references/nested/check.md");
  apply(1, ...retire);
  apply(1, ...retire, "--confirm-plan", "0".repeat(64));
  apply(1, ...retire, "--skill", "review.v2", ...confirm);
  expect(fs.readFileSync(attachment, "utf8")).toBe("Retained bytes");
  apply(0, ...retire, ...confirm);
  expect(fs.existsSync(old)).toBe(false);
  expect(fs.existsSync(path.join(dir, "review.v2/SKILL.md"))).toBe(true);
  apply(0, ...retire, ...confirm, "--check");
  apply(0, ...args, "--check");
  const undo = preview(...restore);
  apply(1, ...restore, ...confirm);
  put(attachment, "Occupied");
  apply(1, ...restore, ...undo);
  expect(fs.readFileSync(attachment, "utf8")).toBe("Occupied");
  fs.rmSync(old, { recursive: true });
  apply(0, ...restore, ...undo);
  apply(0, ...restore, ...undo, "--check");
  apply(1, ...retire, ...confirm);
  expect(fs.readFileSync(attachment, "utf8")).toBe("Retained bytes");
}, 60000);

it("rejects shared roots, local changes, foreign sources and unowned directories", () => {
  config([codex, claude], ["copy"]);
  apply(0, "--adapter", "codex", "--adapter", "claude");
  config([codex, claude], ["current"]);
  apply(0, "--adapter", "codex", "--adapter", "claude");
  const args = ["--scope", "project", "--retire-skill", "copy", "--adapter"];
  apply(1, ...args, "codex", "--dry-run");
  const confirmed = preview(...args, "claude");
  const source = path.join(home, "other");
  put(path.join(source, "jue.config.js"), fs.readFileSync(path.join(project, "jue.config.js"), "utf8"));
  apply(1, ...args, "claude", "--config", source, ...confirmed);
  const dir = path.join(project, ".claude/skills/copy");
  put(path.join(dir, "extra"), "local");
  apply(1, ...args, "claude", ...confirmed);
  expect(fs.readFileSync(path.join(dir, "extra"), "utf8")).toBe("local");
  put(path.join(project, ".claude/skills/personal/SKILL.md"), "Personal");
  apply(1, "--adapter", "claude", "--scope", "project", "--retire-skill", "personal", "--dry-run");
  expect(fs.existsSync(path.join(project, ".agents/skills/copy/SKILL.md"))).toBe(true);
}, 30000);

it("keeps an already satisfied Markdown requirement across target orders", () => {
  put(path.join(project, "provider/package.json"), JSON.stringify({
    name: "team-provider", version: "1.0.0", main: "index.js", peerDependencies: { "ai-jue-core": "^3.0.0" },
  }));
  put(path.join(project, "provider/index.js"), `
    const {defineExtension, managedMarkdownFile, CANONICAL_CAPABILITY_TYPES} =
      require(${JSON.stringify(path.resolve(__dirname, "../../ai-jue-core"))});
    const file = managedMarkdownFile({filePath: root => require("node:path").join(root, "shared.md")});
    const adapter = (id, text) => ({
      id, metadata: {defaultArtifact:"project", artifacts:[{id:"project"}]},
      capabilities: Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(k => [k,"supported"])),
      read: async () => ({}),
      write: async (_, ctx) => file.write(ctx.artifactRoot, text, id),
      confirm: async () => ({target:id,status:"unconfirmed"})
    });
    exports.default = defineExtension({adapters:[adapter("team-a","first"),adapter("team-b","second"),adapter("team-c","first")]});
  `);
  config(["./provider"]);
  apply(0, "--adapter", "team-a");
  const file = path.join(project, "shared.md");
  const initial = fs.readFileSync(file);
  for (const [first, second] of [["team-a", "team-b"], ["team-b", "team-a"]]) {
    for (const flags of [[], ["--dry-run"], ["--check"]]) {
      expect(apply(1, "--adapter", first, "--adapter", second, ...flags)).toContain("shared.md");
      expect(fs.readFileSync(file)).toEqual(initial);
    }
  }
  apply(0, "--adapter", "team-a", "--adapter", "team-c", "--check");
}, 30000);

it("rejects unknown entries and revalidates the backup before restore", () => {
  const args = ["--adapter", "claude", "--scope", "project"];
  const retire = [...args, "--retire-skill", "first"];
  const restore = [...args, "--restore-skill", "first"];
  config([claude], ["first"]);
  apply(0, ...args);
  config([claude], ["second"]);
  apply(0, ...args);
  const confirm = preview(...retire);
  const dir = path.join(project, ".claude/skills/first");
  const extra = path.join(dir, "other");
  fs.mkdirSync(extra);
  apply(1, ...retire, ...confirm);
  fs.rmdirSync(extra);
  if (process.platform !== "win32") {
    fs.symlinkSync(path.join(dir, "SKILL.md"), extra);
    apply(1, ...retire, ...confirm);
    fs.unlinkSync(extra);
    fs.linkSync(path.join(dir, "SKILL.md"), path.join(home, "linked"));
    apply(1, ...retire, ...confirm);
    fs.unlinkSync(path.join(home, "linked"));
  }
  apply(0, ...retire, ...confirm);
  const undo = preview(...restore);
  const backups = path.join(home, ".ai-jue/backups/retired");
  const file = path.join(backups, fs.readdirSync(backups)[0], "SKILL.md");
  put(file, "Edited backup");
  apply(1, ...restore, ...undo);
  expect(fs.readFileSync(file, "utf8")).toBe("Edited backup");
  expect(fs.existsSync(dir)).toBe(false);
}, 30000);

it("reverses the directory move if the signed record cannot be committed", () => {
  const dir = ".claude/skills/previous";
  const options = { home, source: project, writer: "verified-target" };
  const store = ownership(project, "project", options);
  const files = new Map([["SKILL.md", Buffer.from("Original")]]);
  const changes = planFiles(dir, new Map(), files).map(change => ({ ...change, scope: "project" as const }));
  const receipt = store.plan(dir, changes, false, new Set(files.keys()))!;
  applyChangesOrThrow(project, changes);
  applyChangesOrThrow(store.runtime, [receipt]);
  const record = path.join(store.runtime, receipt.path);
  const before = fs.readFileSync(record);
  const plan = { adapter: claudeExtension.adapters[0], scope: "project" as const, artifactRoot: project };
  const current = { skills: { current: { name: "current", description: "Retained", prompt: "Current" } } };
  const request = { name: "previous", restore: false, preview: true, check: false };
  const output = vi.spyOn(logger, "log").mockImplementation(() => {});
  const rename = fs.renameSync;
  try {
    expect(() => moveSkill(request, plan, {}, options)).toThrow();
    moveSkill(request, plan, current, options);
    const confirm = String(output.mock.calls.at(-1)?.[0]).split(" ")[1];
    vi.spyOn(fs, "renameSync").mockImplementation((from, to) => {
      if (to === record) throw new Error("Record unavailable");
      rename(from, to);
    });
    expect(() => moveSkill({ ...request, preview: false, confirm }, plan, current, options)).toThrow("Record unavailable");
    expect(fs.readFileSync(path.join(project, dir, "SKILL.md"), "utf8")).toBe("Original");
    expect(fs.readFileSync(record)).toEqual(before);
  } finally {
    vi.restoreAllMocks();
  }
});

it("requires every enrolled consumer before updating the same skill directory", () => {
  const agy = path.resolve(__dirname, "../../ai-jue-adapter-antigravity");
  const both = ["--adapter", "codex", "--adapter", "agy"];
  const write = (prompt: string) => put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: [codex, agy], skills: { shared: { name: "shared", description: "Shared", prompt } },
  }));
  write("original");
  apply(0, "--adapter", "codex");
  apply(0, ...both);
  write("replacement");
  for (const flags of [["--dry-run"], ["--check"], []])
    expect(apply(1, "--adapter", "codex", ...flags)).toContain("antigravity");
  expect(fs.readFileSync(path.join(project, ".agents/skills/shared/SKILL.md"), "utf8")).toContain("original");
  apply(0, ...both);
  apply(0, ...both, "--check");
}, 30000);

it("retains omitted commands and protects a locally edited command", () => {
  const file = path.join(project, ".claude/commands");
  const args = ["--adapter", "claude"];
  put(path.join(file, "local.md"), "handwritten");
  const write = (id: string) => put(path.join(project, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude], commands: { [id]: { prompt: "source" } } }));
  write("team.v1");
  apply(0, ...args);
  expect(fs.readFileSync(path.join(file, "local.md"), "utf8")).toBe("handwritten");
  write("team.v2");
  expect(apply(0, ...args)).toContain("team.v1.md");
  expect(fs.existsSync(path.join(file, "team.v1.md"))).toBe(true);
  put(path.join(file, "team.v2.md"), "personal");
  apply(1, ...args);
  expect(fs.readFileSync(path.join(file, "team.v2.md"), "utf8")).toBe("personal");
  write("local");
  apply(1, ...args, "--dry-run");
});

it("owns a named MCP definition without adopting neighbors or carrying old environment entries", () => {
  const file = path.join(project, ".mcp.json");
  const args = ["--adapter", "claude"];
  const write = (name: string, server: object) => put(path.join(project, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude], mcp: { servers: { [name]: server } } }));
  const local = { command: "local" };
  const data = () => JSON.parse(fs.readFileSync(file, "utf8"));
  put(file, JSON.stringify({ mcpServers: { local }, other: 1 }));
  write("local", local);
  apply(0, ...args);
  write("local", { command: "foreign" });
  apply(1, ...args, "--check");
  write("team.docs", { command: "first", env: { SAMPLE: "${SAMPLE}" } });
  apply(0, ...args);
  put(file, JSON.stringify({ ...data(), other: 2 }));
  write("team.docs", { command: "second" });
  apply(0, ...args);
  expect(data()).toEqual({ mcpServers: { local, "team.docs": { command: "second" } }, other: 2 });
  write("next", { command: "third" });
  expect(apply(0, ...args)).toContain("team.docs");
  const changed = data();
  changed.mcpServers.next.command = "manual";
  put(file, JSON.stringify(changed));
  expect(apply(1, ...args)).not.toContain("manual");
  expect(data()).toEqual(changed);
}, 30000);

it("combines independent JSON fields and rejects conflicting readers in both orders", () => {
  put(path.join(project, "provider/package.json"), JSON.stringify({
    name: "team-provider", version: "1.0.0", main: "index.js", peerDependencies: { "ai-jue-core": "^3.2.5" },
  }));
  put(path.join(project, "provider/index.js"), `
    const {defineExtension,mergedJsonFile,CANONICAL_CAPABILITY_TYPES} =
      require(${JSON.stringify(path.resolve(__dirname, "../../ai-jue-core"))});
    const adapter = (id,key,value,mode) => ({
      id, metadata:{defaultArtifact:"project",artifacts:[{id:"project"}]},
      capabilities:Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(k=>[k,"supported"])),
      read:async()=>({}),
      write:async(_,ctx)=>mergedJsonFile({filePath:r=>require("path").join(r,"shared.json"),key,keyMode:mode})
        .write(ctx.artifactRoot,value,id),
      confirm:async()=>({target:id,status:"unconfirmed"})
    });
    exports.default=defineExtension({adapters:[
      adapter("left","left",1),adapter("right","right",2),adapter("other","left",3),
      adapter("entry-a","servers",{"a.b":{command:"a"}},"entries"),
      adapter("entry-b","servers",{b:{command:"b"}},"entries")
    ]});
  `);
  config(["./provider"]);
  const file = path.join(project, "shared.json");
  put(file, '{"local":true}');
  const pair = ["--adapter", "left", "--adapter", "right"];
  apply(3, ...pair, "--check");
  expect(fs.existsSync(path.join(project, ".ai-jue"))).toBe(false);
  apply(0, ...pair);
  apply(0, ...pair, "--check");
  apply(0, "--adapter", "entry-a", "--adapter", "entry-b");
  expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
    local: true, left: 1, right: 2, servers: { "a.b": { command: "a" }, b: { command: "b" } },
  });
  const before = fs.readFileSync(file);
  for (const [a, b] of [["left", "other"], ["other", "left"]])
    for (const flags of [[], ["--dry-run"], ["--check"]])
      expect(apply(1, "--adapter", a, "--adapter", b, ...flags)).toContain("shared.json");
  expect(fs.readFileSync(file)).toEqual(before);
}, 30000);

it("keeps project and home records independent and rejects foreign sources and tampered state", () => {
  const args = ["--adapter", "claude", "--scope", "user"];
  const configAt = (root: string, cmd: string) => put(path.join(root, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude], mcp: { servers: { library: { command: cmd } } } }));
  const file = path.join(home, ".claude.json");
  configAt(project, "original");
  apply(0, ...args);
  const original = fs.readFileSync(file);
  const foreign = path.join(home, "another");
  configAt(foreign, "replacement");
  apply(1, ...args, "--config", foreign);
  configAt(project, "updated");
  apply(0, "--adapter", "claude", "--scope", "project");
  expect(fs.readFileSync(file)).toEqual(original);
  const dir = path.join(home, ".ai-jue/receipts");
  const record = path.join(dir, fs.readdirSync(dir)[0]);
  expect(fs.readFileSync(record, "utf8")).not.toContain("original");
  put(record, "{}");
  apply(1, ...args);
  expect(fs.readFileSync(file)).toEqual(original);
});

function outputArgs(args: string[], action = "--retire-output") {
  const report = apply(0, ...args, "--dry-run");
  const id = report.match(new RegExp(action + " ([a-f0-9]{16})"))?.[1];
  expect(id, report).toBeTruthy();
  return [...args, action, id!];
}

it("requires a live source, an exclusive consumer and fresh JSON plan before moving a service", () => {
  const buddy = path.resolve(__dirname, "../../ai-jue-adapter-workbuddy");
  const args = ["--adapter", "claude", "--scope", "project"];
  const file = path.join(project, ".mcp.json");
  const write = (ids: string[]) => put(path.join(project, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude, buddy], mcp: { servers: Object.fromEntries(ids.map(id => [id, { command: "node" }])) } }));
  write(["demo.docs", "next"]);
  apply(0, ...args);
  write(["next"]);
  const retire = outputArgs(args);
  const token = preview(...retire);
  const initial = fs.readFileSync(file, "utf8");
  const changed = JSON.stringify({ ...JSON.parse(initial), other: "private-neighbor" });
  put(file, changed);
  expect(apply(1, ...retire, ...token)).not.toContain("private-neighbor");
  expect(fs.readFileSync(file, "utf8")).toBe(changed);
  for (const invalid of [["--retire-skill", "old"], ["--restore-output", retire.at(-1)!],
    ["--all"], ["--sync"], ["--skill", "next"], ["--skip-unsupported"], ["--watch"]])
    apply(1, ...retire, ...invalid, "--dry-run");
  const alternate = path.join(home, "alternate");
  put(path.join(alternate, "jue.config.js"), fs.readFileSync(path.join(project, "jue.config.js"), "utf8"));
  apply(1, ...retire, "--config", alternate, "--dry-run");
  write([]);
  apply(1, ...retire, "--dry-run");
  write(["demo.docs", "next"]);
  apply(1, ...retire, "--dry-run");
  apply(0, ...args, "--adapter", "workbuddy");
  write(["next"]);
  expect(apply(0, ...args, "--dry-run")).not.toContain("--retire-output");
  apply(1, ...retire, ...token);
  expect(fs.readFileSync(file, "utf8")).toBe(changed);
}, 30000);

it("backs up only the named user service, rejects occupied slots, replay and changed backups", () => {
  const args = ["--adapter", "claude", "--scope", "user"];
  const file = path.join(home, ".claude.json");
  put(file, JSON.stringify({ unrelated: "local-setting" }));
  const write = (include: boolean) => put(path.join(project, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude], mcp: { servers: { next: { command: "node" },
      ...(include && { "old.v1": { command: "node", args: ["service.js"] } }) } } }));
  write(true);
  apply(0, ...args);
  write(false);
  const retire = outputArgs(args);
  const token = preview(...retire);
  const backups = path.join(home, ".ai-jue/backups/retired");
  expect(fs.existsSync(backups)).toBe(false);
  apply(0, ...retire, ...token);
  const backup = path.join(backups, fs.readdirSync(backups)[0]);
  const bytes = fs.readFileSync(backup, "utf8");
  expect(bytes).toContain("service.js");
  expect(bytes).not.toMatch(/local-setting|next/);
  if (process.platform !== "win32") expect(fs.statSync(backup).mode & 0o777).toBe(0o600);
  const restore = outputArgs(args, "--restore-output");
  const undo = preview(...restore);
  const after = fs.readFileSync(file, "utf8");
  write(true);
  apply(1, ...args);
  write(false);
  const occupied = JSON.parse(after);
  occupied.mcpServers["old.v1"] = { command: "local" };
  put(file, JSON.stringify(occupied));
  apply(1, ...restore, ...undo);
  expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(occupied);
  put(file, after);
  put(backup, "changed");
  apply(1, ...restore, ...undo);
  expect(fs.readFileSync(file, "utf8")).toBe(after);
  put(backup, bytes);
  apply(0, ...restore, ...undo);
  apply(1, ...retire, ...token);
  expect(JSON.parse(fs.readFileSync(file, "utf8")).mcpServers["old.v1"].args).toEqual(["service.js"]);
}, 30000);

it("refuses edited, linked and replaced Markdown files and restores their mode", () => {
  const args = ["--adapter", "claude", "--scope", "project"];
  const file = path.join(project, ".claude/commands/old.md");
  const write = (include: boolean) => put(path.join(project, "jue.config.js"), "module.exports=" +
    JSON.stringify({ extensions: [claude], commands: { next: { prompt: "next" }, ...(include && { old: { prompt: "old" } }) } }));
  write(true);
  apply(0, ...args);
  write(false);
  const retire = outputArgs(args);
  const before = fs.readFileSync(file, "utf8");
  // Establish a different mode from the later 0600 regardless of the runner's umask.
  if (process.platform !== "win32") fs.chmodSync(file, 0o644);
  const token = preview(...retire);
  put(file, "local");
  apply(1, ...retire, ...token);
  expect(fs.readFileSync(file, "utf8")).toBe("local");
  put(file, before);
  if (process.platform !== "win32") {
    const other = path.join(home, "other");
    fs.renameSync(file, other);
    fs.symlinkSync(other, file);
    apply(1, ...retire, "--dry-run");
    fs.unlinkSync(file);
    fs.linkSync(other, file);
    apply(1, ...retire, "--dry-run");
    fs.unlinkSync(other);
    // Keep the original inode alive while substituting identical bytes and mode.
    fs.renameSync(file, other);
    put(file, before);
    fs.chmodSync(file, 0o644);
    expect(fs.statSync(file).ino).not.toBe(fs.statSync(other).ino);
    apply(1, ...retire, ...token);
    expect(fs.readFileSync(file, "utf8")).toBe(before);
    fs.unlinkSync(file);
    fs.renameSync(other, file);
    fs.chmodSync(file, 0o600);
    apply(1, ...retire, ...token);
    expect(fs.readFileSync(file, "utf8")).toBe(before);
  }
  apply(0, ...retire, ...preview(...retire));
  const restore = outputArgs(args, "--restore-output");
  apply(0, ...restore, ...preview(...restore));
  expect(fs.readFileSync(file, "utf8")).toBe(before);
  if (process.platform !== "win32") expect(fs.statSync(file).mode & 0o777).toBe(0o600);
}, 30000);

it.each([".claude/commands/old.md", ".mcp.json"])("rolls back %s and its signed record, then permits a verified retry", async file => {
  const keys = file.endsWith("json") ? ["mcpServers", "old"] : [];
  const original = keys.length ? '{"mcpServers":{"old":{"command":"node"}},"keep":true}' : "private marker";
  const target = path.join(project, file);
  put(target, original);
  if (process.platform !== "win32") fs.chmodSync(target, 0o600);
  const owner = { home, source: project };
  const plan: OutputPlan = { root: project, owner, adapter: "test", writer: "provider", scope: "project",
    outputs: [{ file: "next.md", keys: [], hash: hashArtifactContent("next") }], skills: [], selected: false };
  const store = ownership(project, "project", owner);
  const old = { file, keys, hash: keys.length ? jsonHash({ command: "node" }) : hashArtifactContent(original),
    writer: plan.writer, source: hashArtifactContent(project), consumers: ["test"] };
  const receipt = store.snapshot(ledger).update([old]);
  applyChangesOrThrow(store.runtime, [receipt]);
  const record = path.join(store.runtime, receipt.path);
  const initial = fs.readFileSync(record);
  const move = { output: true, name: outputId(old), restore: false, preview: true, check: false };
  const log = vi.spyOn(logger, "log").mockImplementation(() => {});
  const previewMove = async () => {
    await moveOutput(move, plan);
    return { ...move, preview: false, confirm: String(log.mock.calls.at(-1)?.[0]).split(" ")[1] };
  };
  try {
    await expect(moveOutput(move, { ...plan, writer: "replacement" })).rejects.toThrow();
    const confirmed = await previewMove();
    const write = fs.writeFileSync;
    let failed = false;
    vi.spyOn(fs, "writeFileSync").mockImplementation((name, data, options) => {
      if (!failed && name === record) {
        failed = true;
        throw new Error("Record unavailable");
      }
      write(name, data, options);
    });
    await expect(moveOutput(confirmed, plan)).rejects.toThrow();
    expect(failed).toBe(true);
    expect(fs.readFileSync(target, "utf8")).toBe(original);
    if (process.platform !== "win32") expect(fs.statSync(target).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(record)).toEqual(initial);
    expect(await moveOutput(await previewMove(), plan)).toBe(0);
    expect(fs.readFileSync(record)).not.toEqual(initial);
  } finally {
    vi.restoreAllMocks();
  }
});

for (const [kind, adapter, peer, file] of [
  ["skill", "codex", "antigravity", ".agents/skills/team.v1/SKILL.md"],
  ["service", "claude", "workbuddy", ".mcp.json"],
] as const) {
  defineSharedConsumerSuite({
    testApi: { describe, it, expect }, cli, kind, adapter, peer, file,
    neighborFile: file.replace("team.v1", "team.v2"),
    serviceKeys: kind === "service" ? ["mcpServers"] : undefined,
    extensions: [adapter, peer].map(name => path.resolve(__dirname, "../../ai-jue-adapter-" + name)),
  });
}

it("requires joint verification for legacy consumers and keeps detached services protected from retirement", () => {
  const buddy = path.resolve(__dirname, "../../ai-jue-adapter-workbuddy");
  const args = ["--adapter", "claude", "--scope", "project"];
  const both = [...args, "--adapter", "workbuddy"];
  const write = (include: boolean) => put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: [claude, buddy], mcp: { servers: { current: { command: "current" },
      ...(include && { "team.v1": { command: "node" } }) } },
  }));
  write(true);
  apply(0, ...both);
  const store = ownership(project, "project", { home, source: project });
  const snapshot = store.snapshot<RecordEntry[]>(ledger);
  const legacy = snapshot.prior!.map(({ writers, ...rest }) => rest);
  const id = outputId(legacy.find(record => record.keys.includes("team.v1"))!);
  applyChangesOrThrow(store.runtime, [snapshot.update(legacy)]);
  const detach = [...args, "--detach-consumer", "workbuddy", "--shared-asset", id];
  apply(1, ...detach, "--dry-run");
  apply(0, ...both);
  const token = preview(...detach);
  apply(1, ...detach.map(arg => arg === "project" ? "user" : arg), ...token);
  const foreign = path.join(home, "foreign");
  put(path.join(foreign, "jue.config.js"), fs.readFileSync(path.join(project, "jue.config.js"), "utf8"));
  apply(1, ...detach, ...token, "--config", foreign);
  apply(0, ...detach, ...token);
  write(false);
  expect(apply(0, ...args, "--dry-run")).not.toContain("--retire-output " + id);
  apply(1, ...args, "--retire-output", id, "--dry-run");
  expect(JSON.parse(fs.readFileSync(path.join(project, ".mcp.json"), "utf8")).mcpServers["team.v1"]).toEqual({ command: "node" });
}, 30000);

it.each(["skill", "service"] as const)("shared consumer: rolls back a failed %s detachment receipt write and retries the same confirmation", async kind => {
  const skill = kind === "skill";
  const remaining = skill ? "codex" : "claude";
  const peerSelector = skill ? "antigravity" : "workbuddy";
  const extensions = [remaining, peerSelector].map(name => path.resolve(__dirname, "../../ai-jue-adapter-" + name));
  const entries = Object.fromEntries(["team.v1", "team.v2"].map(name =>
    [name, skill ? { name, description: "Shared", prompt: name } : { command: "node", args: [name] }]));
  put(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions, ...(skill ? { skills: entries } : { mcp: { servers: entries } }),
  }));
  apply(0, "--adapter", remaining, "--adapter", peerSelector, "--scope", "project");

  const owner = { home, source: project };
  const store = ownership(project, "project", owner);
  const dir = ".agents/skills/team.v1";
  const file = skill ? dir + "/SKILL.md" : ".mcp.json";
  const skillState = store.snapshot<Receipt>(dir);
  const serviceState = store.snapshot<RecordEntry[]>(ledger);
  const service = serviceState.prior?.find(entry => entry.file === file && entry.keys.includes("team.v1"));
  const registration = skill ? skillState.prior : service;
  expect(registration?.consumers).toHaveLength(2);
  const [adapter, peer] = registration!.consumers!;
  const writer = registration!.writers?.[adapter];
  expect(writer).toBeTruthy();
  const receipt = skill ? skillState.update(skillState.prior!) : serviceState.update(serviceState.prior!);
  const record = path.join(store.runtime, receipt.path);
  const plan: OutputPlan = { root: project, owner, scope: "project", adapter, writer,
    selected: false, outputs: skill ? [] : [service!], skills: skill ? [dir] : [] };
  const id = outputId(skill ? { file: dir, keys: [], hash: null } : service!);
  const request = { detach: peer, name: id, restore: false, preview: true, check: false };
  const log = vi.spyOn(logger, "log").mockImplementation(() => {});
  const original = fs.readFileSync(record);
  const output = fs.readFileSync(path.join(project, file));
  const before = sharedFixtureDigest(home);
  const write = fs.writeFileSync;
  let injected = false;
  let changed = false;
  try {
    expect(await sharedAssets(plan, request)).toBe(0);
    const confirm = String(log.mock.calls.at(-1)?.[0]).match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
    expect(confirm).toBeTruthy();
    expect(sharedFixtureDigest(home)).toBe(before);
    const confirmed = { ...request, preview: false, confirm };
    const fault = vi.spyOn(fs, "writeFileSync").mockImplementation((name, data, options) => {
      write(name, data, options);
      // Fail after a real receipt write, not before the transaction starts.
      if (!injected && name === record) {
        injected = true;
        changed = !fs.readFileSync(record).equals(original);
        throw new Error("Synthetic receipt write failure");
      }
    });
    try {
      await expect(sharedAssets(plan, confirmed)).rejects.toThrow();
      expect(injected).toBe(true);
      expect(changed).toBe(true);
      expect(sharedFixtureDigest(home)).toBe(before);
    } finally {
      fault.mockRestore();
    }
    expect(await sharedAssets(plan, confirmed)).toBe(0);
    expect(fs.readFileSync(path.join(project, file))).toEqual(output);
    const after = skill ? store.snapshot<Receipt>(dir).prior :
      store.snapshot<RecordEntry[]>(ledger).prior?.find(entry => outputId(entry) === id);
    expect(after?.consumers).toEqual([adapter]);
    expect(after?.detached?.consumer).toBe(peer);
    const committed = sharedFixtureDigest(home);
    expect(committed).not.toBe(before);
    expect(await sharedAssets(plan, { ...confirmed, check: true })).toBe(0);
    expect(sharedFixtureDigest(home)).toBe(committed);
  } finally {
    vi.restoreAllMocks();
  }
}, 45000);
