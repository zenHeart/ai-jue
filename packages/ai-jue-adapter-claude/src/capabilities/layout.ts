import fs from "fs";
import path from "path";

export type ArtifactKind = "project" | "plugin";

/**
 * A .claude directory selects project components. Without a layout marker,
 * read() distinguishes standalone instructions from a manifest-less Plugin
 * using the components actually recognized by the mappings.
 */
export function isProjectLayout(root: string): boolean {
  return fs.existsSync(path.join(root, ".claude"));
}

/** Return a managed layout only when the root contains an unambiguous marker. */
export function detectArtifactKind(root: string): ArtifactKind | undefined {
  if (isProjectLayout(root)) return "project";
  if (fs.existsSync(path.join(root, ".claude-plugin", "plugin.json"))) {
    return "plugin";
  }
  return undefined;
}

/** Where per-capability component directories live for a given layout. */
export function componentRoot(root: string, artifactKind: ArtifactKind): string {
  return artifactKind === "project" ? path.join(root, ".claude") : root;
}
