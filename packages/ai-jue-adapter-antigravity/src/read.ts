import { readCapabilities, resolveReadArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { context } from "./capabilities/context";
import { detectArtifactKind, type AntigravityArtifactKind } from "./capabilities/layout";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const artifactKind = resolveReadArtifactKind(
    readContext.artifactKind,
    ["project", "plugin"] as const,
    () => detectArtifactKind(readContext.artifactRoot),
    "project",
  ) as AntigravityArtifactKind;
  const scope = readContext.scope;
  const canonical = readCapabilities(
    artifactKind === "plugin"
      ? {
          rules: rules(artifactKind, "project"),
          skills: skills(artifactKind, "project"),
          agents: agents(artifactKind, "project"),
          hooks: hooks(artifactKind, "project"),
          mcp: mcp(artifactKind, "project"),
        }
      : scope === "user"
        ? {
            context: context("user"),
            rules: rules(artifactKind, "user"),
            skills: skills(artifactKind, "user"),
            agents: agents(artifactKind, "user"),
            hooks: hooks(artifactKind, "user"),
            mcp: mcp(artifactKind, "user"),
          }
        : {
            context: context("project"),
            rules: rules(artifactKind, "project"),
            skills: skills(artifactKind, "project"),
            agents: agents(artifactKind, "project"),
            hooks: hooks(artifactKind, "project"),
            mcp: mcp(artifactKind, "project"),
          },
    readContext.artifactRoot,
  );
  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
