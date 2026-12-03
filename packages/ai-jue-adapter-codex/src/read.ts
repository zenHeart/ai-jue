import { readCapabilities, resolveReadArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { detectArtifactKind } from "./capabilities/layout";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const artifactRoot = readContext.artifactRoot;
  const artifactKind = resolveReadArtifactKind(
    readContext.artifactKind,
    ["project", "plugin"] as const,
    () => detectArtifactKind(artifactRoot),
    "project",
  );
  const canonical = readCapabilities(
    artifactKind === "project"
      ? readContext.scope === "user"
        ? {
            context: context("user"),
            skills: skills(artifactKind),
            mcp: mcp(artifactKind, "user"),
          }
        : {
            context: context("project"),
            commands: commands(),
            agents: agents(),
            skills: skills(artifactKind),
            hooks: hooks(),
            mcp: mcp(artifactKind, "project"),
          }
      : {
          commands: commands(),
          agents: agents(),
          skills: skills(artifactKind),
          hooks: hooks(),
          mcp: mcp(artifactKind, "project"),
        },
    artifactRoot,
  );
  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
