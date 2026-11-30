import { readCapabilities, toCanonicalDocument } from "ai-jue-core";
import type { CanonicalDocument, ReadContext as CoreReadContext } from "ai-jue-core";
import { context } from "./capabilities/context";
<<<<<<< HEAD
import { cron } from "./capabilities/cron";
import { detectArtifactKind } from "./capabilities/layout";
=======
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
import { mcp } from "./capabilities/mcp";
import { skills } from "./capabilities/skills";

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
<<<<<<< HEAD
 *   - `tools.hermes.cron` ← `cron/jobs.json` (target-private pass-through;
 *     written to `readContext.tools.hermes.cron` when the caller supplies
 *     `readContext.tools`, keeping `CanonicalDocument` closed to 6 capabilities)
=======
 *   - `cron`             ← target-private `tools.hermes.cron` on write; it is
 *     intentionally outside the Canonical read result
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
 */
export async function read(readContext: ReadContext): Promise<CanonicalDocument> {
  const { artifactRoot, artifactKind, tools } = readContext;
  const canonical = readCapabilities(
    {
      context: context(),
      hooks: { read: () => undefined, write: () => [] },
      commands: { read: () => undefined, write: () => [] },
      agents: { read: () => undefined, write: () => [] },
      mcp: mcp(),
      skills: skills(),
    },
    artifactRoot,
  );

  const kind = artifactKind ?? detectArtifactKind(artifactRoot) ?? "workspace";
  if (tools && kind !== "skill-plugin" && kind !== "plugin") {
    const cronJobs = cron().read(artifactRoot);
    if (cronJobs !== undefined) {
      const existingHermes =
        tools.hermes && typeof tools.hermes === "object" && !Array.isArray(tools.hermes)
          ? tools.hermes
          : {};
      tools.hermes = {
        ...existingHermes,
        cron: cronJobs,
      };
    }
  }

  return toCanonicalDocument(canonical as unknown as Record<string, unknown>);
}
