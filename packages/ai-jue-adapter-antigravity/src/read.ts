import { readCapabilities, resolveReadArtifactKind, scopedArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { context } from "./capabilities/context";
import { detectArtifactKind } from "./capabilities/layout";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const artifactKind = resolveReadArtifactKind(
    scopedArtifactKind(readContext, "project"),
    ["project", "plugin"] as const,
    () => detectArtifactKind(readContext.artifactRoot),
    "project",
  );
  const scope = readContext.scope;
  const canonical = readCapabilities(
    {
      ...(artifactKind === "project" ? { context: context(scope) } : {}),
      rules: rules(artifactKind, scope),
      skills: skills(artifactKind, scope),
      agents: agents(artifactKind, scope),
      hooks: hooks(artifactKind, scope),
      mcp: mcp(artifactKind, scope),
    },
    readContext.artifactRoot,
  );
  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
