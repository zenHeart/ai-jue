import { mergeReadToolValues, readCapabilities, resolveReadArtifactKind, scopedArtifactKind, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { context } from "./capabilities/context";
import { cron } from "./capabilities/cron";
import { detectArtifactKind, hermesRoot } from "./capabilities/layout";
import { mcp } from "./capabilities/mcp";
import { skillPluginSkills, skills } from "./capabilities/skills";

export type ReadContext = CoreReadContext;

/**
 * Hermes Adapter's read: thin composition over the verified Hermes workspace
 * surfaces:
 *   - `context.global`   ← workspace-root `MEMORY.md`
 *   - `hooks`            ← empty no-op (the real ~/.hermes/hooks/ is empty)
 *   - `mcp`              ← config.yaml's `mcp.servers` block
 *   - `commands`         ← no-op (Hermes has no per-workspace commands/)
 *   - `agents`           ← no-op (the single-agent runtime reads config.yaml)
 *   - `skills`           ← `skills/<cat>/<name>/SKILL.md` (3-level shape)
 *   - `tools.hermes.cron` ← `cron/jobs.json` (target-private pass-through;
 *     written to `readContext.tools.hermes.cron` when the caller supplies
 *     `readContext.tools`, keeping `CanonicalDocument` closed to 6 capabilities)
 */
export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const { artifactRoot, tools } = readContext;
  const kind = resolveReadArtifactKind(
    scopedArtifactKind(readContext, "workspace"),
    ["workspace", "skill-plugin", "plugin"] as const,
    () => detectArtifactKind(artifactRoot),
    "workspace",
  );
  const root = hermesRoot(artifactRoot, readContext.scope);
  const canonical = readCapabilities(
    kind === "workspace"
      ? readContext.scope === "user"
        ? {
            context: context("user"),
            mcp: mcp(),
            skills: skills(),
          }
        : {
            context: context("project"),
            hooks: { read: () => undefined, write: () => [] },
            commands: { read: () => undefined, write: () => [] },
            agents: { read: () => undefined, write: () => [] },
            mcp: mcp(),
            skills: skills(),
          }
      : { skills: skillPluginSkills() },
    root,
  );

  if (tools && kind === "workspace") {
    const cronJobs = cron().read(root);
    if (cronJobs !== undefined) {
      mergeReadToolValues(readContext, "hermes", { cron: cronJobs });
    }
  }

  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
