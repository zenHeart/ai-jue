import path from "path";
import { directoryPerItem } from "ai-jue-core";
import type { CapabilityMapping } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

export function skills(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<Record<string, unknown>> {
  return directoryPerItem({
    dirPath: (root) => path.join(componentRoot(root, kind, scope), "skills"),
    mainFileName: "SKILL.md",
    bundleKeys: ["references", "scripts", "assets", "files"],
  });
}
