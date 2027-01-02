import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isWithinRoot, resolvePathWithinRoot } from "ai-jue-core";
import { BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap } from "./builtin-adapter-bootstrap";

export const CONFIG_FILE = "jue.config.js";
export const ASSET_DIR = ".agents";
export const EXTENSION_ASSET_FILE = "extensions.json";
/** These flat native files can also be Jue project inputs. */
export function isProjectMarkdown(file: string): boolean {
  return /^\.agents\/(rules|agents)\/[^/]+\.md$/.test(file);
}
export const DEFAULT_RUNTIME = ".ai-jue";

/** macOS exposes temporary homes through /var and /private/var interchangeably. */
export function userHome(home = os.homedir()): string {
  return fs.existsSync(home) ? fs.realpathSync(home) : path.resolve(home);
}

/** Resolve worktree markers (including linked worktrees) without running project code. */
export function workspaceRoot(cwd = process.cwd(), home = userHome()): string {
  const start = path.resolve(cwd);
  for (let dir = start; dir !== path.dirname(dir) && dir !== home; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, ".git"))) return dir;
  }
  return start;
}

/** An explicit config source never changes the authorized destination. */
export function sourceRoot(location: string | undefined, workspace: string): string {
  if (!location) return workspace;
  const file = path.resolve(location);
  const stat = fs.lstatSync(file);
  if (stat.isDirectory()) return file;
  if (stat.isFile() && path.basename(file) === CONFIG_FILE) return path.dirname(file);
  throw new Error("Expected a directory or " + CONFIG_FILE);
}

function overlaps(a: string, b: string): boolean {
  return isWithinRoot(a, b) || isWithinRoot(b, a);
}

/** Resolve existing ancestors too. Reject aliases to managed inputs before any creation or cleanup. */
function validateRuntime(root: string, runtime: string, scope: "project" | "user",
  composition: readonly BuiltinAdapterBootstrap[]): string {
  const reserved = new Set([".git", ASSET_DIR, "AGENTS.md", CONFIG_FILE, "node_modules"]);
  // Retain historical native-path protection even when an Adapter is disabled.
  // Additional host profiles can reserve paths, never remove baseline protection.
  for (const { discovery, skillRoots, inventorySkillRoots = [] } of [...BUILTIN_ADAPTER_BOOTSTRAP, ...composition]) {
    for (const marker of discovery) reserved.add(marker.split("/")[0]);
    for (const layout of [...skillRoots, ...inventorySkillRoots]) {
      const relative = layout[scope];
      if (relative) reserved.add(relative.split("/")[0]);
    }
  }
  const segments = path.relative(root, runtime).split(path.sep).map(name => name.toLowerCase());
  if (isWithinRoot(runtime, root) || [...reserved].some(name => segments.includes(name.toLowerCase())))
    throw new Error("Runtime directory overlaps a protected path.");
  return runtime;
}

export function userRuntime(home = os.homedir(), override = process.env.JUE_HOME,
  composition: readonly BuiltinAdapterBootstrap[] = []): string {
  const file = override ?? path.join(home, DEFAULT_RUNTIME);
  if (!path.isAbsolute(file) || /[\0\r\n"]/.test(file)) throw new Error("JUE_HOME requires an absolute directory.");
  let absolute = path.resolve(file);
  // A launcher can retain the OS spelling of HOME while the caller has already
  // resolved it. Rebase only that exact alias, never a user-controlled child link.
  const loginHome = os.homedir();
  if (loginHome !== home && isWithinRoot(loginHome, absolute) && userHome(loginHome) === home)
    absolute = path.resolve(home, path.relative(loginHome, absolute));
  const root = isWithinRoot(home, absolute) ? home : path.parse(absolute).root;
  const runtime = resolvePathWithinRoot(root, path.relative(root, absolute), { rejectSymlinks: true });
  return validateRuntime(home, runtime, "user", composition);
}

export function projectRuntime(root: string, relative = DEFAULT_RUNTIME, home = os.homedir(),
  composition: readonly BuiltinAdapterBootstrap[] = []): string {
  const runtime = resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
  if (overlaps(runtime, userRuntime(home, undefined, composition))) throw new Error("Project and user runtime directories overlap.");
  return validateRuntime(root, runtime, "project", composition);
}
