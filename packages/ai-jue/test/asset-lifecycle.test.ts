import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { ownership } from "../src/ownership";
import { planFiles } from "../src/personal-sync/skills";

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

function apply(code: number, ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, "apply", ...args], {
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
