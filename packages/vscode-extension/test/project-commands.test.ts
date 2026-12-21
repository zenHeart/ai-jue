import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activate } from "../src/extension";

const host = vi.hoisted(() => ({
  commands: new Map<string, () => Promise<void>>(),
  workspace: { isTrusted: true, workspaceFolders: [] as { uri: { fsPath: string; scheme: string } }[] },
  executeTask: vi.fn(),
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  showWarningMessage: vi.fn(),
  showQuickPick: vi.fn(),
  showInputBox: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("child_process", () => ({
  execFile: (_bin: string, args: string[], _options: object, done: (error: unknown, value?: object) => void) => {
    const reply = host.sync(args.slice(1));
    done(reply?.error, { stdout: reply?.stdout ?? '{"status":"unbound"}' });
  },
}));

vi.mock("vscode", () => ({
  StatusBarAlignment: { Right: 2 },
  window: {
    createStatusBarItem: () => ({ show() {} }),
    onDidChangeWindowState: vi.fn(),
    showErrorMessage: host.showErrorMessage,
    showInformationMessage: host.showInformationMessage,
    showWarningMessage: host.showWarningMessage,
    showQuickPick: host.showQuickPick,
    showInputBox: host.showInputBox,
  },
  workspace: {
    workspaceFolders: host.workspace.workspaceFolders,
    registerTextDocumentContentProvider: vi.fn(),
    get isTrusted() { return host.workspace.isTrusted; },
  },
  Uri: { file: (file: string) => file },
  commands: { executeCommand: vi.fn(), registerCommand: (name: string, fn: () => Promise<void>) => host.commands.set(name, fn) },
  tasks: { executeTask: host.executeTask },
  ProcessExecution: class {
    constructor(public process: string, public args: string[], public options: object) {}
  },
  Task: class {
    constructor(_definition: object, _scope: object, _name: string, _source: string, public execution: object) {}
  },
}));

let root: string;
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue editor & ")));
  host.workspace.workspaceFolders.push({ uri: { fsPath: root, scheme: "file" } });
  activate({ subscriptions: [] } as unknown as Parameters<typeof activate>[0]);
});

afterEach(() => {
  host.workspace.workspaceFolders.length = 0;
  host.workspace.isTrusted = true;
  host.commands.clear();
  vi.resetAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

it.each([
  ["init", ["init"]],
  ["apply", ["apply"]],
  ["check", ["apply", "--check"]],
] as const)("starts %s with the extension CLI in an empty project", async (name, args) => {
  await host.commands.get("ai-jue." + name)!();
  const cli = path.join(path.dirname(require.resolve("ai-jue/package.json")), "dist", "cli.js");
  expect(host.executeTask).toHaveBeenCalledWith(expect.objectContaining({
    execution: { process: "node", args: [cli, ...args], options: { cwd: root } },
    presentationOptions: expect.objectContaining({ focus: true }),
  }));
});

it("respects a workspace installation with spaces in its path", async () => {
  const local = path.join(root, "node_modules", "ai-jue");
  fs.mkdirSync(local, { recursive: true });
  fs.writeFileSync(path.join(local, "package.json"), '{"name":"ai-jue"}');
  await host.commands.get("ai-jue.apply")!();
  expect(host.executeTask.mock.calls[0]?.[0].execution.args).toEqual([path.join(local, "dist", "cli.js"), "apply"]);
});

it("leaves untrusted workspaces untouched", async () => {
  host.workspace.isTrusted = false;
  await host.commands.get("ai-jue.init")!();
  expect(host.executeTask).not.toHaveBeenCalled();
  expect(host.showErrorMessage).toHaveBeenCalledWith(expect.stringMatching(/trust/i));
});

it("keeps remote URI paths out of local tasks", async () => {
  host.workspace.workspaceFolders[0].uri.scheme = "vscode-remote";
  await host.commands.get("ai-jue.check")!();
  expect(host.executeTask).not.toHaveBeenCalled();
  expect(host.showErrorMessage).toHaveBeenCalledWith(expect.stringMatching(/local workspace/));
});

it.each(["update", "manageSync"])("allows cancelling %s before binding a device", async command => {
  await host.commands.get("ai-jue." + command)!();
  expect(host.showQuickPick).toHaveBeenCalledWith(expect.any(Array), { placeHolder: "Connect personal AI skills" });
  expect(host.sync.mock.calls.every(([args]) => args[0] === "inspect")).toBe(true);
});

function boundDevice(error?: object) {
  host.sync.mockImplementation(([action]) => action === "inspect"
    ? { stdout: '{"status":"Current","targets":["claude","codex"]}' }
    : { error, stdout: '{"files":[],"pending":[],"conflicts":[]}' });
}

it("shows partial progress and routes sync conflicts to management", async () => {
  const report = { files: [{ action: "update" }], pending: ["codex/notes"], conflicts: ["claude/review"] };
  boundDevice({ code: 3, stdout: JSON.stringify(report), stderr: "Conflict: claude/review." });
  host.showWarningMessage.mockResolvedValue("Manage sync");
  await host.commands.get("ai-jue.update")!();
  expect(host.showErrorMessage).not.toHaveBeenCalled();
  expect(host.showWarningMessage).toHaveBeenCalledWith(
    expect.stringMatching(/Updated 1.*Local edits: codex\/notes.*Conflict: claude\/review/), "Manage sync",
  );
  expect(host.showQuickPick).toHaveBeenCalledWith(expect.arrayContaining(["Compare and resolve"]), expect.anything());
});

it("reports local edits returned with exit 3", async () => {
  boundDevice({ code: 3, stdout: '{"files":[],"pending":["codex/notes"],"conflicts":[]}' });
  await host.commands.get("ai-jue.update")!();
  expect(host.showInformationMessage).toHaveBeenCalledWith(expect.stringContaining("Local edits: codex/notes"));
});

it("keeps a failed receive distinct from a successful zero-diff update", async () => {
  boundDevice({ code: 1, stderr: "[ERROR] Git fetch timed out" });
  await host.commands.get("ai-jue.update")!();
  expect(host.showErrorMessage).toHaveBeenCalledWith("[ERROR] Git fetch timed out");
  expect(host.showInformationMessage).not.toHaveBeenCalled();
});

it("reports zero changes after a repeat update", async () => {
  boundDevice();
  await host.commands.get("ai-jue.update")!();
  expect(host.showInformationMessage).toHaveBeenCalledWith("Updated 0 files. Native discovery unconfirmed.");
});

function compareSkill(response: object) {
  const version = "a".repeat(40);
  const device = { targets: ["claude", "codex"], managed: ["claude/done"], retry: ["codex/review"] };
  const comparison = { version, pairs: [{ file: "SKILL.md", local: "local", remote: "remote" }] };
  host.sync.mockImplementation((args: string[]) => {
    if (args[0] === "inspect") return { stdout: JSON.stringify(device) };
    if (args.includes("--compare")) return { stdout: JSON.stringify(comparison) };
    return response;
  });
  host.showQuickPick.mockResolvedValueOnce("Compare and resolve")
    .mockImplementationOnce(items => items[0]);
  host.showInputBox.mockImplementationOnce(options => options.value);
  host.showInformationMessage.mockResolvedValueOnce("Use incoming");
  return version;
}

it.each([
  { code: 3, conflicts: ["claude/other"], pending: [], message: /Updated 1 file\. Conflict: claude\/other/ },
  { code: 3, conflicts: [], pending: ["codex/notes"], message: /Updated 1 file\. Local edits: codex\/notes/ },
  { code: 0, conflicts: [], pending: [], message: /Updated 1 file\. Native discovery unconfirmed/ },
])("reports remaining edits after accepting a revision: $message", async ({ code, conflicts, pending, message }) => {
  const stdout = JSON.stringify({ files: [{ action: "update" }], conflicts, pending });
  const version = compareSkill(code ? { error: { code, stdout } } : { stdout });
  host.showWarningMessage.mockResolvedValueOnce("Replace");
  await host.commands.get("ai-jue.manageSync")!();
  expect(host.sync).toHaveBeenCalledWith(["apply", "--sync", "--accept-remote", "codex/review", "--trust-revision", version]);
  expect(host.showErrorMessage).not.toHaveBeenCalled();
  const notify = conflicts.length ? host.showWarningMessage : host.showInformationMessage;
  expect(notify.mock.lastCall?.[0]).toMatch(message);
});

it("leaves the skill untouched if the replacement is cancelled", async () => {
  compareSkill({});
  await host.commands.get("ai-jue.manageSync")!();
  expect(host.sync.mock.calls.some(([args]) => args.includes("--accept-remote"))).toBe(false);
  expect(host.showErrorMessage).not.toHaveBeenCalled();
});

it("preserves a real replacement failure even with a report on stdout", async () => {
  compareSkill({ error: { code: 1, stdout: '{"files":[],"pending":[],"conflicts":[]}', stderr: "[ERROR] Remote revision changed." } });
  host.showWarningMessage.mockResolvedValueOnce("Replace");
  await host.commands.get("ai-jue.manageSync")!();
  expect(host.showErrorMessage).toHaveBeenCalledWith("[ERROR] Remote revision changed.");
  expect(host.showInformationMessage).toHaveBeenCalledTimes(1);
});

it("runs the selected CLI through initialization, drift and repeat apply", async () => {
  const { execFileSync, spawnSync } = await vi.importActual<typeof import("node:child_process")>("node:child_process");
  const home = path.join(root, "home");
  fs.mkdirSync(home);
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT,
    HOME: home, USERPROFILE: home, JUE_HOME: path.join(home, ".ai-jue"),
    AI_JUE_DISABLE_AUTO_INSTALL: "1", npm_config_offline: "true",
  };
  // The CLI walks up to the nearest Git root. TMPDIR may be inside another checkout.
  execFileSync("git", ["init", "--quiet"], { cwd: root, env });
  const invoke = async (command: string, status: number) => {
    await host.commands.get("ai-jue." + command)!();
    const { process: bin, args, options } = host.executeTask.mock.lastCall![0].execution;
    // Answer the interactive initializer without installing any packages.
    const result = spawnSync(bin, command === "init" ? [...args, "--yes"] : args,
      { cwd: options.cwd, env, encoding: "utf8", timeout: 15000 });
    expect(result.status, result.stdout + result.stderr).toBe(status);
  };
  await invoke("init", 0);
  const config = path.join(root, "jue.config.js");
  expect(fs.readFileSync(config, "utf8")).toContain("ai-jue-adapter-codex");
  await invoke("check", 3);
  const skill = path.join(root, ".agents/skills/jue/SKILL.md");
  expect(fs.existsSync(skill)).toBe(false);
  await invoke("apply", 0);
  expect(fs.readFileSync(skill, "utf8")).toContain("name: jue");
  await invoke("check", 0);
  await invoke("apply", 0);
  fs.writeFileSync(config, "throw new Error('fixture failure')");
  await invoke("check", 1);
}, 60000);
