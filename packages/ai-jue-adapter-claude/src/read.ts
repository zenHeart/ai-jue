import { readCapabilities, resolveReadArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { hooks } from "./capabilities/hooks";
import { detectArtifactKind } from "./capabilities/layout";
import { mcp } from "./capabilities/mcp";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

/**
 * Reads a Claude Code project or Plugin directory into a `CanonicalDocument`.
 * An explicit `artifactKind` wins; otherwise the layout is detected from
 * `root`. Each Capability's
 * native shape is declared in `./capabilities/*` and driven through the
 * shared capability-mapping engine; `context.global` is the one hand-written
 * case (see `./capabilities/context.ts`).
 */
export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const root = readContext.artifactRoot;
  const scope = readContext.scope;
  const detected = readContext.artifactKind === undefined && scope !== "user"
    ? detectArtifactKind(root) : undefined;
  const artifactKind = resolveReadArtifactKind(
    readContext.artifactKind,
    ["project", "plugin"] as const,
    () => scope === "user" ? "project" : detected,
    "plugin",
  );
  if (scope === "user" && artifactKind !== "project") {
    throw new Error("Claude Code user scope supports only project reads");
  }

  const canonical = readCapabilities(
    {
      rules: rules(artifactKind),
      commands: commands(artifactKind),
      agents: agents(artifactKind),
      skills: skills(artifactKind),
      hooks: hooks(artifactKind),
      mcp: mcp(scope),
    },
    root,
  );

  // Root components identify a manifest-less Plugin. MCP is shared by both
  // layouts, so it must not hide a standalone CLAUDE.md in a project.
  const standalone = readContext.artifactKind === undefined && !detected &&
    Object.keys(canonical).every(key => key === "mcp");
  const global = artifactKind === "project" || standalone ? context(scope).read(root) : undefined;

  return toCanonicalDocument({
    context: global !== undefined ? { global } : undefined,
    ...canonical,
  });
}
