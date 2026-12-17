import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { gitExecutable } from "./git-executable";
import { resolvePathWithinRoot } from "ai-jue-core";
import { ASSET_DIR, DEFAULT_RUNTIME } from "./paths";

function git(root: string, ...args: string[]): string {
  return execFileSync(gitExecutable(), ["-c", "core.fsmonitor=false", ...args], {
    cwd: root, encoding: "utf8", timeout: 15_000, stdio: "pipe",
  });
}

/** An info/exclude file can affect sibling worktrees. Never edit a shared one
 * or follow a gitdir redirect supplied by an untrusted checkout. */
export function excludeGenerated(root: string, files: string[]): void {
  if (!files.length || !fs.lstatSync(path.join(root, ".git"), { throwIfNoEntry: false })?.isDirectory()) return;
  const file = resolvePathWithinRoot(root, ".git/info/exclude", { rejectSymlinks: true });
  if (path.resolve(root, git(root, "rev-parse", "--git-path", "info/exclude").trim()) !== file ||
      git(root, "worktree", "list", "--porcelain", "-z").split("\0").filter(row => row.startsWith("worktree ")).length !== 1) return;
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error("Unexpected Git exclude file.");
  const existing = new Set(stat ? fs.readFileSync(file, "utf8").split(/\r?\n/) : []);
  const rules = new Set<string>();
  for (const name of files) {
    if (/[\r\n\\]| $/.test(name)) throw new Error("Review Git exclusions for unusual file names.");
    const rule = "/" + name.replace(/[*?[\]]/g, "\\$&");
    if (!existing.has(rule)) rules.add(rule);
  }
  if (!rules.size) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, "\n# Jue generated skill files\n" + [...rules].join("\n") + "\n");
}

/** Diagnostics stay independent of executable project configuration. */
export function projectGitFindings(root: string): string[] {
  if (!fs.existsSync(path.join(root, ".git"))) return [];
  const list = (...args: string[]) => git(root, "ls-files", "-z", ...args).split("\0").filter(Boolean);
  return [
    ...list("--cached", "--", DEFAULT_RUNTIME).map(file => "Tracked runtime file: " + JSON.stringify(file)),
    ...list("--others", "--ignored", "--exclude-standard", "--", ASSET_DIR)
      .map(file => "Ignored shared file: " + JSON.stringify(file)),
  ];
}
