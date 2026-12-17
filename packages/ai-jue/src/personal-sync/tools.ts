import { spawnSync } from "node:child_process";
import { gitExecutable } from "../git-executable";

type Tool = "git" | "gh";
type Command = [string, ...string[]];

function available(name: string) {
  const executable = name === "git" ? gitExecutable() : name;
  return spawnSync(executable, ["--version"], { stdio: "ignore", windowsHide: true, timeout: 8000 }).status === 0;
}

/** Use a known package ID and an existing package manager. Never elevate or automate sign-in. */
export function installCommand(tool: Tool, platform: NodeJS.Platform, exists: (name: string) => boolean): Command | undefined {
  if (platform === "win32") {
    if (exists("winget")) return ["winget", "install", "--id", tool === "git" ? "Git.Git" : "GitHub.cli", "--exact", "--source", "winget", "--scope", "user"];
    return;
  }
  if (exists("brew")) return ["brew", "install", tool];
  if (platform !== "linux") return;
  if (exists("apt-get")) return ["apt-get", "install", "-y", tool];
  if (exists("dnf")) return ["dnf", "install", "-y", tool];
  if (exists("pacman")) return ["pacman", "-S", "--needed", "--noconfirm", tool === "gh" ? "github-cli" : "git"];
}

export function prepareSyncTools(github: boolean, preview: boolean) {
  const tools: Tool[] = github ? ["git", "gh"] : ["git"];
  for (const tool of tools) {
    if (available(tool)) {
      process.stdout.write(tool + " ready\n");
      continue;
    }
    const command = installCommand(tool, process.platform, available);
    const help = tool === "git" ? "https://git-scm.com/install/" : "https://cli.github.com/";
    if (!command) throw new Error("Install " + tool + " from " + help + " then retry.");
    process.stdout.write(command.join(" ") + "\n");
    if (preview) continue;
    const [program, ...args] = command;
    const result = spawnSync(program, args, { stdio: "inherit", timeout: 180_000 });
    if (result.status !== 0) throw new Error("Could not install " + tool + ". Check package permissions or use " + help);
    if (!available(tool)) throw new Error("Reopen the terminal and verify " + tool + " --version before syncing.");
  }
}
