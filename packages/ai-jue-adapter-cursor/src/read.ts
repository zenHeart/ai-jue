import { mergeReadToolValues, readCapabilities, resolveReadArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { readCursorTools } from "./capabilities/cursor-tools";
import { hooks } from "./capabilities/hooks";
import { detectArtifactKind } from "./capabilities/layout";
import { mcp } from "./capabilities/mcp";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const { artifactRoot, scope } = readContext;
  const artifactKind = resolveReadArtifactKind(
    readContext.artifactKind,
    ["project", "plugin"] as const,
    () => detectArtifactKind(artifactRoot),
    "project",
  );

  const canonical = readCapabilities(
    scope === "user"
      ? { skills: skills("project"), mcp: mcp("project", "user") }
      : {
          rules: rules(artifactKind),
          commands: commands(artifactKind),
          skills: skills(artifactKind),
          agents: agents(artifactKind),
          hooks: hooks(artifactKind),
          mcp: mcp(artifactKind, scope),
        },
    artifactRoot,
  );

  if (artifactKind === "project" && scope === "project") {
    const globalContext = context().read(artifactRoot);
    if (typeof globalContext === "string" && globalContext.trim()) {
      canonical.context = { global: globalContext };
    }
    const cursorTools = readCursorTools(artifactRoot);
    if (cursorTools) mergeReadToolValues(readContext, "cursor", cursorTools);
  }

  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
