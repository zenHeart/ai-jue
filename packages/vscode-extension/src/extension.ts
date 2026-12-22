import * as vscode from "vscode";
import { execFile } from "child_process";
import { realpathSync } from "fs";
import { userHome, workspaceRoot } from "ai-jue/dist/paths";
import { promisify } from "util";
import * as path from "path";
import * as os from "os";

const execute = promisify(execFile);
/** Resolve the package providing the jue binary without asking npm to fetch a namesake. */
function cliPath(cwd = __dirname): string {
  const manifest = require.resolve("ai-jue/package.json", { paths: [cwd, __dirname] });
  return path.join(path.dirname(manifest), "dist", "cli.js");
}
const cli = cliPath();
const actions = [
  "Update now",
  "Collect or publish a skill",
  "Compare and resolve",
  "Restore a published skill",
  "Undo last receive",
  "Automatic updates",
  "Show status",
  "Disconnect device",
] as const;

async function run(args: string[], receive = false): Promise<string> {
  try {
    const result = await execute("node", [cli, ...args], {
      cwd: os.homedir(),
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, NO_COLOR: "1" },
    });
    return result.stdout.trim();
  } catch (error) {
    const e = error as Error & { code?: number; stdout?: string; stderr?: string };
    // A receive can apply independent files and return exit 3 for the remaining edits.
    if (receive && e.code === 3 && e.stdout) return e.stdout.trim();
    const message = e.stderr
      ?.split("\n")
      .find((line) => /^(?:Error:|\[ERROR\])/.test(line));
    throw new Error(
      message ||
        "ai-jue failed. Check the CLI installation and repository credentials.",
    );
  }
}
function json<T>(output: string): T {
  // npm prints installation progress before the CLI result on first receive.
  const last = output.trim().split("\n").pop();
  return JSON.parse(last || "{}") as T;
}
interface Device {
  status: string;
  targets?: string[];
  automatic?: boolean;
  managed?: string[];
  retry?: string[];
  source?: string;
  branch?: string;
  version?: string;
  lastApplied?: string;
  selected?: string[];
}
const state = async () => json<Device>(await run(["inspect", "--sync"]));
async function confirm(message: string, action: string): Promise<boolean> {
  return (
    (await vscode.window.showWarningMessage(
      message,
      { modal: true },
      action,
    )) === action
  );
}
async function reviewRevision(error: unknown): Promise<string | undefined> {
  const revision = /--trust-revision ([a-f0-9]{40,64})/.exec(
    (error as Error).message,
  )?.[1];
  if (!revision) throw error;
  const device = await state();
  const review = "Open commit";
  const choice = await vscode.window.showWarningMessage(
    "Review this asset repository before loading its configuration. " +
      device.source +
      " @ " +
      revision,
    { modal: true },
    review,
    "Trust this commit",
  );
  if (choice === review && device.source) {
    const github =
      /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(
        device.source,
      );
    if (github)
      await vscode.env.openExternal(
        vscode.Uri.parse(
          "https://github.com/" + github[1] + "/commit/" + revision,
        ),
      );
    else
      vscode.window.showInformationMessage(
        "Inspect this commit in the local asset repository.",
      );
    return;
  }
  if (choice !== "Trust this commit") return;
  return revision;
}
async function update(): Promise<void> {
  let output: string;
  try {
    output = await run(["apply", "--sync"], true);
  } catch (error) {
    const revision = await reviewRevision(error);
    if (!revision) return;
    const args = ["apply", "--sync", "--trust-revision", revision];
    const preview = json<{ files: { path: string }[] }>(
      await run([...args, "--dry-run"]),
    );
    if (
      !(await confirm(
        "Apply " +
          preview.files.length +
          " file changes?\n" +
          preview.files
            .slice(0, 12)
            .map((f) => f.path)
            .join("\n"),
        "Apply",
      ))
    )
      return;
    output = await run(args, true);
  }
  await reportReceive(output);
}

/** Both update and accepting one incoming skill can leave other targets unresolved. */
async function reportReceive(output: string): Promise<void> {
  const result = json<{ files: unknown[]; pending: string[]; conflicts: string[] }>(output);
  const summary = "Updated " + result.files.length + (result.files.length === 1 ? " file." : " files.") +
    (result.pending.length ? " Local edits: " + result.pending.join(", ") + "." : "");
  if (result.conflicts.length) {
    const choice = await vscode.window.showWarningMessage(
      summary + " Conflict: " + result.conflicts.join(", ") + ".",
      "Manage sync",
    );
    if (choice === "Manage sync") await manage(await state());
    return;
  }
  vscode.window.showInformationMessage(summary + " Native discovery unconfirmed.");
}
async function setup(): Promise<void> {
  const mode = await vscode.window.showQuickPick(
    [
      "Select my private GitHub repository",
      "Enter repository URL or local path",
      "Create a private GitHub repository",
      "Sign in to GitHub",
    ],
    { placeHolder: "Connect personal AI skills" },
  );
  if (!mode) return;
  if (mode === "Sign in to GitHub") {
    const terminal = vscode.window.createTerminal({
      name: "GitHub sign-in",
      cwd: os.homedir(),
      shellPath: "gh",
      shellArgs: [
        "auth",
        "login",
        "--hostname",
        "github.com",
        "--git-protocol",
        "https",
        "--web",
      ],
    });
    terminal.show();
    return;
  }
  let repo: string | undefined;
  if (mode.startsWith("Select")) {
    const { stdout } = await execute(
      "gh",
      [
        "repo",
        "list",
        "--visibility",
        "private",
        "--limit",
        "100",
        "--json",
        "url",
      ],
      { cwd: os.homedir() },
    );
    repo = await vscode.window.showQuickPick(
      (JSON.parse(stdout) as { url: string }[]).map((r) => r.url),
    );
  } else
    repo = await vscode.window.showInputBox({
      prompt: mode.startsWith("Create")
        ? "GitHub OWNER/NAME"
        : "Asset repository URL or local Git path",
    });
  if (!repo) return;
  const targets = await vscode.window.showQuickPick(["claude", "codex"], {
    canPickMany: true,
    placeHolder: "Select Agents on this device",
  });
  if (!targets?.length) return;
  const creating = mode.startsWith("Create");
  const selection: string[] = [];
  if (creating) {
    const source = await vscode.window.showQuickPick(
      ["Start with an empty repository", ...targets],
      { placeHolder: "Collect existing skills from one Agent" },
    );
    if (!source) return;
    if (targets.includes(source)) {
      const candidates = json<string[]>(
        await run(["init", "--scope", "user", "--from", source, "--dry-run"]),
      );
      const selected = await vscode.window.showQuickPick(candidates, {
        canPickMany: true,
        placeHolder: "Select the skills to publish to your private repository",
      });
      if (!selected?.length) return;
      selection.push(
        "--from",
        source,
        ...selected.flatMap((name) => ["--skill", name]),
      );
    }
  } else {
    const scope = await vscode.window.showQuickPick(
      ["All personal skills", "Choose skill names"],
      { placeHolder: "Choose which skills to receive" },
    );
    if (!scope) return;
    if (scope === "Choose skill names") {
      const names = await vscode.window.showInputBox({
        prompt: "Skill names separated by commas",
      });
      if (!names?.trim()) return;
      const picked = names
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);
      if (!picked.length) return;
      selection.push(...picked.flatMap((name) => ["--skill", name]));
    }
  }
  if (
    creating &&
    !(await confirm(
      "Create and publish a private GitHub repository at " + repo + "?",
      "Create repository",
    ))
  )
    return;
  await run([
    "init",
    creating ? "--create-private" : "--sync-repo",
    repo,
    ...targets.flatMap((t) => ["--adapter", t]),
    ...selection,
  ]);
  await update();
}
/** A diff shows one file, but publishing sends the whole skill, including deletions. */
async function publishSkill(key: string, version?: string): Promise<void> {
  const args = ["apply", "--sync", "--publish", key];
  if (version) args.push("--trust-revision", version);
  const summary = await run([...args, "--dry-run"]);
  if (await confirm("Publish " + key + "?\n" + summary, "Publish")) {
    await run(args);
    await update();
  }
}

async function manage(device: Device): Promise<void> {
  if (!device.targets) return setup();
  const action = await vscode.window.showQuickPick([...actions], {
    placeHolder: device.status,
  });
  if (!action) return;
  if (action === "Update now") return update();
  if (action === "Show status") {
    await vscode.window.showInformationMessage(
      [
        device.status,
        device.source,
        device.branch,
        device.version,
        device.lastApplied,
        device.automatic ? "Automatic receive on" : "Automatic receive off",
      ]
        .filter(Boolean)
        .join("\n"),
      { modal: true },
    );
    return;
  }
  if (action === "Automatic updates") {
    const next = device.automatic ? "off" : "on";
    if (
      await confirm(
        "Turn automatic receive " + next + " on this device?",
        "Confirm",
      )
    )
      await run(["apply", "--sync", "--automatic", next]);
    return;
  }
  if (action === "Disconnect device" || action === "Undo last receive") {
    if (await confirm(action + "?", "Confirm"))
      await run([
        "apply",
        "--sync",
        action === "Disconnect device" ? "--disconnect" : "--undo",
      ]);
    return;
  }
  if (action === "Collect or publish a skill") {
    const target = await vscode.window.showQuickPick(device.targets);
    if (!target) return;
    const names = json<string[]>(
      await run(["init", "--from", target, "--scope", "user", "--dry-run"]),
    );
    const name = await vscode.window.showQuickPick(
      names.filter(
        (name) => !device.selected?.length || device.selected.includes(name),
      ),
      {
        placeHolder: "Select one local skill to publish",
      },
    );
    if (!name) return;
    return publishSkill(target + "/" + name);
  }
  const key = await vscode.window.showInputBox({
    prompt: "Skill to compare or restore (TARGET/NAME)",
    value: action === "Compare and resolve" ? device.retry?.[0] ?? device.managed?.[0] : device.managed?.[0],
  });
  if (!key) return;
  if (action === "Restore a published skill") {
    const versions = json<{ revision: string; label: string }[]>(
      await run(["inspect", "--sync", "--history"]),
    );
    const revision = (
      await vscode.window.showQuickPick(
        versions.map((item) => ({
          ...item,
          description: item.revision.slice(0, 10),
        })),
        { placeHolder: "Select a published revision" },
      )
    )?.revision;
    if (!revision) return;
    const args = ["apply", "--sync", "--restore", key, "--revision", revision];
    if (
      await confirm(
        await run([...args, "--dry-run"]),
        "Publish restored version",
      )
    ) {
      await run(args);
      await update();
    }
    return;
  }
  const compare = ["apply", "--sync", "--compare", key];
  let output: string;
  try {
    output = await run(compare);
  } catch (error) {
    const revision = await reviewRevision(error);
    if (!revision) return;
    output = await run([...compare, "--trust-revision", revision]);
  }
  const result = json<{
    version: string;
    pairs: { file: string; local: string | null; remote: string | null }[];
  }>(output);
  if (!result.pairs.length) {
    await vscode.window.showInformationMessage("No differences for " + key);
    return;
  }
  const selected = await vscode.window.showQuickPick(
    result.pairs.map((p) => ({ label: p.file, pair: p })),
  );
  if (!selected) return;
  const uri = (file: string | null) =>
    file ? vscode.Uri.file(file) : vscode.Uri.parse("ai-jue-empty:/empty");
  await vscode.commands.executeCommand(
    "vscode.diff",
    uri(selected.pair.remote),
    uri(selected.pair.local),
    key + " · Incoming ↔ Local",
  );
  const choice = await vscode.window.showInformationMessage(
    "Resolve all files in " + key,
    "Use incoming",
    "Publish local",
    "Keep editing",
  );
  if (
    choice === "Use incoming" &&
    (await confirm("Replace local skill " + key + "?", "Replace"))
  ) {
    const receipt = await run([
      "apply",
      "--sync",
      "--accept-remote",
      key,
      "--trust-revision",
      result.version,
    ], true);
    await reportReceive(receipt);
  }
  if (choice === "Publish local") await publishSkill(key, result.version);
}

/** Keep task scope, CLI resolution and the Git root used by Jue on the same folder. */
async function projectFolder(): Promise<vscode.WorkspaceFolder | undefined> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) throw new Error("Open a workspace first.");
  const required = "Open a trusted local workspace to run project commands.";
  if (!vscode.workspace.isTrusted) throw new Error(required);
  const folder = folders.length === 1 ? folders[0] : await vscode.window.showWorkspaceFolderPick({
    placeHolder: "Choose the project for ai-jue",
  });
  if (!folder) return;
  const { scheme, fsPath } = folder.uri;
  const stillOpen = vscode.workspace.workspaceFolders?.some(f => f.uri.scheme === scheme && f.uri.fsPath === fsPath);
  if (!vscode.workspace.isTrusted || scheme !== "file" || !stillOpen) throw new Error(required);
  const cwd = realpathSync(fsPath);
  const home = userHome();
  if (cwd === home) throw new Error("Open a project folder instead of your home directory.");
  if (workspaceRoot(cwd, home) !== cwd)
    throw new Error("Open the Git repository root in VS Code to run ai-jue project commands.");
  return folder;
}

export function activate(context: vscode.ExtensionContext) {
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100,
  );
  status.text = "$(sync) AI-Jue";
  status.command = "ai-jue.update";
  status.tooltip = "Update personal skills";
  status.show();
  async function refresh() {
    try {
      const device = await state();
      const needsReview =
        /conflict|unresolved|trust-revision|failed|timed out|local changes/i.test(
          device.status,
        );
      status.text = needsReview ? "$(warning) AI-Jue" : "$(sync) AI-Jue";
      status.tooltip = device.targets
        ? device.status + " · Click to update"
        : "Connect personal AI skills";
    } catch (error) {
      status.text = "$(warning) AI-Jue";
      status.tooltip = (error as Error).message;
    }
  }
  void refresh();
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((window) => {
      if (window.focused) void refresh();
    }),
  );
  const command = (name: string, work: () => Promise<unknown>) =>
    vscode.commands.registerCommand(name, async () => {
      try {
        await work();
      } catch (error) {
        vscode.window.showErrorMessage((error as Error).message);
      } finally {
        await refresh();
      }
    });
  context.subscriptions.push(
    status,
    vscode.workspace.registerTextDocumentContentProvider("ai-jue-empty", {
      provideTextDocumentContent: () => "",
    }),
    command("ai-jue.update", async () =>
      (await state()).targets ? update() : setup(),
    ),
    command("ai-jue.manageSync", async () => manage(await state())),
  );
  for (const name of ["init", "apply", "check"]) {
    context.subscriptions.push(
      command("ai-jue." + name, async () => {
        const folder = await projectFolder();
        if (!folder) return;
        const cwd = folder.uri.fsPath;
        const args = name === "check" ? ["apply", "--check"] : [name];
        const task = new vscode.Task(
          { type: "ai-jue", command: name }, folder, name, "ai-jue",
          new vscode.ProcessExecution("node", [cliPath(cwd), ...args], { cwd }),
        );
        task.presentationOptions = { focus: true };
        await vscode.tasks.executeTask(task);
      }),
    );
  }
}
