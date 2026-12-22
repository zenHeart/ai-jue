import { readCapabilities, resolveReadArtifactKind, scopedArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { skills } from "./capabilities/skills";
import { detectArtifactKind, workspaceRoot } from "./capabilities/layout";

export type ReadContext = CoreReadContext;

export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const { artifactRoot } = readContext;
  const artifactKind = resolveReadArtifactKind(
    scopedArtifactKind(readContext, "workspace"),
    ["workspace", "compatible-bundle", "plugin", "bundle"] as const,
    () => detectArtifactKind(artifactRoot),
    "workspace",
  );
  if (artifactKind !== "workspace") {
    throw new Error("OpenClaw read supports workspace Artifacts only");
  }
  const root = workspaceRoot(artifactRoot, readContext.scope);
  const canonical = readCapabilities(
    readContext.scope === "user"
      ? {
          context: context(),
          skills: skills(),
          hooks: hooks(),
        }
      : {
          context: context(),
          commands: commands(),
          agents: agents(),
          skills: skills(),
          hooks: hooks(),
          mcp: mcp(),
        },
    root,
  );
  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
