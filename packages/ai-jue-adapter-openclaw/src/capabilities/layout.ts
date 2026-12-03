import fs from "fs";
import path from "path";
import type { ApplyScope } from "ai-jue-core";

/**
 * OpenClaw Artifact kinds (RFC-0002):
 * - `workspace`: project tree (AGENTS.md / skills / hooks) — JUE-302
 * - `compatible-bundle`: Claude or Codex plugin directory installable via
 *   `openclaw plugins install` (Format: bundle). No third dialect.
 */
export type OpenClawArtifactKind = "workspace" | "compatible-bundle";

/** OpenClaw's default user workspace lives under the authorized home root. */
export function workspaceRoot(root: string, scope: ApplyScope): string {
  return scope === "user" ? path.join(root, ".openclaw", "workspace") : root;
}

export function isWorkspaceLayout(root: string): boolean {
  return (
    fs.existsSync(path.join(root, "AGENTS.md")) ||
    fs.existsSync(path.join(root, "skills")) ||
    fs.existsSync(path.join(root, "hooks"))
  );
}

export function isCompatibleBundleLayout(root: string): boolean {
  return (
    fs.existsSync(path.join(root, ".claude-plugin", "plugin.json")) ||
    fs.existsSync(path.join(root, ".codex-plugin", "plugin.json")) ||
    fs.existsSync(path.join(root, ".cursor-plugin", "plugin.json"))
  );
}

export function detectArtifactKind(root: string): OpenClawArtifactKind {
  // A compatible-bundle marker wins over the workspace fallback.
  if (isCompatibleBundleLayout(root)) return "compatible-bundle";
  return "workspace";
}
