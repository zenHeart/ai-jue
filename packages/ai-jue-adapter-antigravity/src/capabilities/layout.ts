import fs from "fs";
import path from "path";

export type AntigravityArtifactKind = "project" | "plugin";

export function detectArtifactKind(root: string): AntigravityArtifactKind | undefined {
  if (fs.existsSync(path.join(root, "plugin.json")) || fs.existsSync(path.join(root, ".antigravity-plugin", "plugin.json"))) {
    return "plugin";
  }
  if (fs.existsSync(path.join(root, ".agents")) || fs.existsSync(path.join(root, "AGENTS.md"))) {
    return "project";
  }
  return undefined;
}

export function componentRoot(root: string, artifactKind: AntigravityArtifactKind, scope: "project" | "user"): string {
  if (artifactKind === "plugin") return root;
  return scope === "project" ? path.join(root, ".agents") : path.join(root, ".gemini", "config");
}
