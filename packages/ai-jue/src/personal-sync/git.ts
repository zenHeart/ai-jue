import { execFileSync, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { gitExecutable } from "../git-executable";

const options = [
  "-c",
  "core.hooksPath=" + os.devNull,
  "-c",
  "protocol.ext.allow=never",
];
const environment = () => ({
  ...process.env,
  GIT_TERMINAL_PROMPT: "0",
  GCM_INTERACTIVE: "never",
  SSH_ASKPASS_REQUIRE: "never",
});

function failure(operation: string): Error {
  return new Error(
    "Git " +
      operation +
      " failed. Check connectivity, credentials, branch and concurrent changes.",
  );
}

/** Local Git reads use a separate output channel. Never include Git stderr or URLs in device status. */
export function git(cwd: string, ...args: string[]): string {
  try {
    return execFileSync(gitExecutable(), [...options, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: environment(),
      windowsHide: true,
      timeout: 60_000,
      killSignal: "SIGKILL",
    }).trimEnd();
  } catch {
    throw failure(args[0]);
  }
}

/** Git can silently omit ignored descendants even when adding a directory succeeds. */
export function stagePublication(root: string, ...paths: string[]): void {
  if (git(root, "ls-files", "--others", "--ignored", "--exclude-standard", "-z", "--", ...paths))
    throw new Error("Git excluded files from publication. Check .gitignore and global Git ignore rules.");
  git(root, "add", "-A", "--", ...paths);
}

/** A credential helper or SSH can outlive git and keep its pipes open. Kill the
 * isolated tree at the deadline, then let the normal sync error path release the lock. */
export function transfer(
  cwd: string,
  operation: "fetch" | "clone" | "push",
  args: string[],
  // A cold clone transfers full history and can exceed a polling interval's
  // transport budget even when authentication and subsequent fetches are fast.
  timeoutMs = operation === "clone" ? 300_000 : 60_000,
): Promise<void> {
  const windows = process.platform === "win32";
  return new Promise((resolve, reject) => {
    const child = spawn(gitExecutable(), [...options, operation, ...args], {
      cwd,
      env: environment(),
      stdio: "ignore",
      windowsHide: true,
      detached: !windows,
    });
    const timer = setTimeout(() => {
      let cleanupFailed = false;
      if (child.pid && child.exitCode === null) {
        try {
          if (windows) {
            // Task Scheduler can start children at low priority. Give taskkill
            // time to enumerate descendants before terminating the parent.
            execFileSync(
              path.join(
                process.env.SystemRoot || "C:\\Windows",
                "System32",
                "taskkill.exe",
              ),
              ["/PID", String(child.pid), "/T", "/F"],
              { stdio: "ignore", windowsHide: true, timeout: 60_000 },
            );
          } else {
            process.kill(-child.pid, "SIGKILL");
          }
        } catch {
          // The parent may have exited while its process tree was being enumerated.
          cleanupFailed = true;
          child.kill("SIGKILL");
        }
      }
      const retry =
        operation === "push"
          ? "Check the remote commit before retrying."
          : "Check non-interactive Git access and retry.";
      const cleanup = cleanupFailed
        ? " Process tree cleanup could not be confirmed."
        : "";
      reject(new Error("Git " + operation + " timed out. " + retry + cleanup));
    }, timeoutMs);
    child.once("error", () => {
      clearTimeout(timer);
      reject(failure(operation));
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(failure(operation));
    });
  });
}
