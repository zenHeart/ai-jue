import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activate } from "../src/extension";

const host = vi.hoisted(() => ({
  commands: new Map<string, () => Promise<void>>(),
  workspace: { isTrusted: true, workspaceFolders: [] as { uri: { fsPath: string; scheme: string } }[] },
  executeTask: vi.fn(),
  pickFolder: vi.fn(),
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
    showWorkspaceFolderPick: host.pickFolder,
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
    constructor(_definition: object, public scope: object, _name: string, _source: string, public execution: object) {}
  },
}));

let root: string;
beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue editor & ")));
  fs.mkdirSync(path.join(root, ".git"));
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
  expect(host.pickFolder).not.toHaveBeenCalled();
  const cli = path.join(path.dirname(require.resolve("ai-jue/package.json")), "dist", "cli.js");
  expect(host.executeTask).toHaveBeenCalledWith(expect.objectContaining({
    execution: { process: "node", args: [cli, ...args], options: { cwd: root } },
    presentationOptions: expect.objectContaining({ focus: true }),
  }));
});

function secondFolder() {
  const folder = { uri: { fsPath: path.join(root, "second project"), scheme: "file" } };
  fs.mkdirSync(path.join(folder.uri.fsPath, ".git"), { recursive: true });
  host.workspace.workspaceFolders.push(folder);
  return folder;
}

it.each(["init", "apply", "check"])("uses the selected folder and its CLI for %s", async name => {
  const folder = secondFolder();
  const cwd = folder.uri.fsPath;
  const local = path.join(cwd, "node_modules", "ai-jue");
  fs.mkdirSync(local, { recursive: true });
  fs.writeFileSync(path.join(local, "package.json"), '{"name":"ai-jue"}');
  host.pickFolder.mockResolvedValueOnce(folder);
  await host.commands.get("ai-jue." + name)!();
  expect(host.pickFolder).toHaveBeenCalledOnce();
  expect(host.executeTask).toHaveBeenCalledOnce();
  const task = host.executeTask.mock.calls[0][0];
  expect(task.scope).toBe(folder);
  expect(task.execution.options.cwd).toBe(cwd);
  expect(task.execution.args[0]).toBe(path.join(local, "dist", "cli.js"));
});

it.each(["init", "apply", "check"])("does not fall back to the first folder after cancelling %s", async name => {
  secondFolder();
  await host.commands.get("ai-jue." + name)!();
  expect(host.executeTask).not.toHaveBeenCalled();
  expect(host.showErrorMessage).not.toHaveBeenCalled();
});

it.each(["removed", "remote", "untrusted"])("rejects the %s destination when the picker returns", async state => {
  const folder = secondFolder();
  host.pickFolder.mockImplementationOnce(() => {
    if (state === "removed") host.workspace.workspaceFolders.pop();
    if (state === "remote") folder.uri.scheme = "vscode-remote";
    if (state === "untrusted") host.workspace.isTrusted = false;
    return folder;
  });
  await host.commands.get("ai-jue.apply")!();
  expect(host.executeTask).not.toHaveBeenCalled();
  expect(host.showErrorMessage).toHaveBeenCalledOnce();
});

it.each(["init", "apply", "check"])("stops %s before the CLI can select an enclosing Git root", async name => {
  const child = path.join(root, "subproject");
  fs.mkdirSync(child);
  host.workspace.workspaceFolders[0].uri.fsPath = child;
  await host.commands.get("ai-jue." + name)!();
  expect(host.executeTask).not.toHaveBeenCalled();
  expect(host.showErrorMessage).toHaveBeenCalledWith(expect.stringMatching(/repository root/i));
});

it("keeps the home directory out of project tasks", async () => {
  host.workspace.workspaceFolders[0].uri.fsPath = os.homedir();
  await host.commands.get("ai-jue.init")!();
  expect(host.executeTask).not.toHaveBeenCalled();
});

it("accepts a linked worktree inside a repository", async () => {
  const linked = path.join(root, "linked");
  fs.mkdirSync(linked);
  fs.writeFileSync(path.join(linked, ".git"), "gitdir: ../.git/worktrees/linked");
  host.workspace.workspaceFolders[0].uri.fsPath = linked;
  await host.commands.get("ai-jue.check")!();
  expect(host.executeTask.mock.calls[0][0].execution.options.cwd).toBe(linked);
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

function compareSkill(response: object, choice = "Use incoming") {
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
  host.showInformationMessage.mockResolvedValueOnce(choice);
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

it("previews the entire local skill against the compared revision before publishing", async () => {
  const version = compareSkill({ stdout: "2 files changed" }, "Publish local");
  await host.commands.get("ai-jue.manageSync")!();
  expect(host.sync).toHaveBeenCalledWith(["apply", "--sync", "--publish", "codex/review", "--trust-revision", version, "--dry-run"]);
  expect(host.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining("2 files changed"), { modal: true }, "Publish");
  expect(host.sync.mock.calls.filter(([args]) => args.includes("--publish"))).toHaveLength(1);
});

it("keeps the reviewed commit pinned through preview and confirmation", async () => {
  const version = compareSkill({ stdout: '{"files":[],"pending":[],"conflicts":[]}' }, "Publish local");
  host.showWarningMessage.mockResolvedValueOnce("Publish");
  await host.commands.get("ai-jue.manageSync")!();
  const publish = ["apply", "--sync", "--publish", "codex/review", "--trust-revision", version];
  expect(host.sync.mock.calls.filter(([args]) => args.includes("--publish")))
    .toEqual([[[...publish, "--dry-run"]], [publish]]);
  expect(host.sync).toHaveBeenCalledWith(["apply", "--sync"]);
  expect(host.showErrorMessage).not.toHaveBeenCalled();
});

it("does not offer to publish an incomplete skill", async () => {
  compareSkill({ error: { code: 1, stderr: "[ERROR] Git excluded files." } }, "Publish local");
  await host.commands.get("ai-jue.manageSync")!();
  expect(host.showWarningMessage).not.toHaveBeenCalled();
  expect(host.showErrorMessage).toHaveBeenCalledWith("[ERROR] Git excluded files.");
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

it.each(["single", "multi"])("runs the CLI through initialization, drift and repeat apply in a %s-root workspace", async layout => {
  const { execFileSync, spawnSync } = await vi.importActual<typeof import("node:child_process")>("node:child_process");
  const home = path.join(root, "home");
  fs.mkdirSync(home);
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT,
    HOME: home, USERPROFILE: home, JUE_HOME: path.join(home, ".ai-jue"),
    AI_JUE_DISABLE_AUTO_INSTALL: "1", npm_config_offline: "true",
  };
  // The CLI walks up to the nearest Git root. TMPDIR may be inside another checkout.
  const folder = layout === "multi" ? secondFolder() : host.workspace.workspaceFolders[0];
  const project = folder.uri.fsPath;
  host.pickFolder.mockResolvedValue(folder);
  execFileSync("git", ["init", "--quiet"], { cwd: project, env });
  const invoke = async (command: string, status: number) => {
    await host.commands.get("ai-jue." + command)!();
    const { process: bin, args, options } = host.executeTask.mock.lastCall![0].execution;
    // Answer the interactive initializer without installing any packages.
    const result = spawnSync(bin, command === "init" ? [...args, "--yes"] : args,
      { cwd: options.cwd, env, encoding: "utf8", timeout: 15000 });
    expect(result.status, result.stdout + result.stderr).toBe(status);
  };
  await invoke("init", 0);
  const config = path.join(project, "jue.config.js");
  expect(fs.readFileSync(config, "utf8")).toContain("ai-jue-adapter-codex");
  await invoke("check", 3);
  const skill = path.join(project, ".agents/skills/jue/SKILL.md");
  expect(fs.existsSync(skill)).toBe(false);
  await invoke("apply", 0);
  expect(fs.readFileSync(skill, "utf8")).toContain("name: jue");
  await invoke("check", 0);
  await invoke("apply", 0);
  fs.writeFileSync(config, "throw new Error('fixture failure')");
  await invoke("check", 1);
  if (layout === "multi") {
    expect(fs.existsSync(path.join(root, "jue.config.js"))).toBe(false);
    expect(fs.existsSync(path.join(root, ".agents"))).toBe(false);
  }
}, 60000);
