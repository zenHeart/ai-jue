import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activeAgent, discoverAssets } from "../src/discovery";
import { installCommand } from "../src/personal-sync/tools";
import { mergeConfigWithLayeredContext } from "../src/merge";

let home: string, project: string;
const cli = path.resolve(__dirname, "../dist/cli.js");
function write(name: string, body: string) {
  fs.mkdirSync(path.dirname(name), { recursive: true });
  fs.writeFileSync(name, body);
}
function invoke(args: string[], expected = 0) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: project, encoding: "utf8", timeout: 15000,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home, AI_JUE_DISABLE_AUTO_INSTALL: "1" },
  });
  expect(result.status, result.stdout + result.stderr).toBe(expected);
  return result.stdout;
}
function codex(name: string, cwd: string, id = name) {
  write(path.join(home, ".codex/sessions/2026/12/15", name + ".jsonl"), [
    { type: "session_meta", payload: { cwd, id } },
    { type: "response_item", payload: { role: "user", content: [{ type: "input_text", text: "Run integration tests PRIVATE" }] } },
    { type: "event_msg", payload: { type: "user_message", message: "Run integration tests PRIVATE" } },
    { type: "event_msg", payload: { type: "user_message", message: "# AGENTS.md review the code" } },
  ].map(row => JSON.stringify(row)).join("\n"));
}
const inspect = () => discoverAssets(project, home, { CODEX_THREAD_ID: "private" }, undefined, true);
beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue discover ")));
  project = path.join(home, "project");
  fs.mkdirSync(project);
});
afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

describe("local discovery", () => {
  it("distinguishes environment from installation and never evaluates project config", () => {
    write(path.join(project, "ai.config.js"), 'throw Error("unexpected execution")');
    write(path.join(home, ".claude.json"), "PRIVATE");
    write(path.join(home, ".claude/skills/review/SKILL.md"), "PRIVATE");
    write(path.join(project, ".ai/skills/review/SKILL.md"), "PRIVATE");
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
        type: "user", sessionId: id, cwd: home, message: { role: "user", content: "review the code PRIVATE" },
      }));
    }
    write(path.join(project, "nested/.git"), "gitdir: fixture");
    codex("other", project + "-sibling");
    codex("nested", path.join(project, "nested"));
    expect(inspect()).toMatchObject({ destination: "~/.ai-jue/.ai/skills/", sessions: { scope: "user", candidates: [{ topic: "code-review", sessions: 2 }] } });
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
  it("isolates starter installation from project configuration and other user files", () => {
    write(path.join(project, "ai.config.js"), 'throw Error("unexpected execution")');
    const unrelated = path.join(home, ".agents/skills/private/SKILL.md");
    write(unrelated, "unchanged");
    const args = ["apply", "--base-skills", "--adapter", "codex", "--scope", "user"];
    invoke([...args, "--dry-run"]);
    expect(fs.readdirSync(path.dirname(path.dirname(unrelated)))).toEqual(["private"]);
    invoke(args);
    invoke([...args, "--check"]);
    expect(fs.readFileSync(unrelated, "utf8")).toBe("unchanged");
    expect(fs.readdirSync(project)).toEqual(["ai.config.js"]);
  }, 30000);
  it("captures a personal source, preserves attachments and refuses partial overwrites", () => {
    const source = path.join(project, ".claude/skills/review");
    write(path.join(source, "SKILL.md"), "---\nname: review\ndescription: Review a change\n---\nRead references/check.md");
    write(path.join(source, "references/check.md"), "receipt");
    const capture = ["init", "--from", "claude", "--skill", "review", "--destination", "user"];
    invoke([...capture, "--dry-run"]);
    const library = path.join(home, ".ai-jue");
    expect(fs.existsSync(library)).toBe(false);
    invoke(capture);
    write(path.join(home, "ai.config.js"), 'throw Error("unexpected parent config")');
    const args = ["apply", "--skill", "review", "--config", library, "--adapter", "codex"];
    invoke(args);
    const dest = path.join(project, ".agents/skills/review/references/check.md");
    expect(fs.readFileSync(dest, "utf8")).toBe("receipt");
    write(dest, "local edits");
    invoke(args, 1);
    expect(fs.readFileSync(dest, "utf8")).toBe("local edits");
  }, 30000);
  it("overrides a directory body through prompt and preserves its references", () => {
    const original = { skills: { review: { content: "first", references: { "read.md": "one" } } } };
    const next = mergeConfigWithLayeredContext(original, { skills: { review: { prompt: "second" } } });
    expect(next.skills?.review).toMatchObject({ content: "second", prompt: "second", references: { "read.md": "one" } });
    expect(() => mergeConfigWithLayeredContext({}, { skills: { a: { content: "a", prompt: "b" } } })).toThrow(/Conflicting/);
  });
});
