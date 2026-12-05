import path from "path";
import { flatMarkdownDirectory } from "ai-jue-core";
import type { CapabilityMapping } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

export function agents(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<Record<string, unknown>> {
  return flatMarkdownDirectory({
    dirPath: (root) => path.join(componentRoot(root, kind, scope), "agents"),
  });
}
