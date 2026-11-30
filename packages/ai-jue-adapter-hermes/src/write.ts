import { assertNoLiteralCredentials, writeCapabilities } from "ai-jue-core";
import type {
  ArtifactChange,
  CanonicalDocument,
  WriteContext as CoreWriteContext,
} from "ai-jue-core";
import { context } from "./capabilities/context";
import { cron, extractHermesCron } from "./capabilities/cron";
import { mcp } from "./capabilities/mcp";
import { writeSkillPlugin } from "./capabilities/skill-plugin";
import { skills } from "./capabilities/skills";

export type WriteContext = CoreWriteContext;

const TARGET = "hermes";

type HermesCronJobs = Record<string, Record<string, unknown>>;

function readCronConfig(toolsConfig: Record<string, unknown> | undefined): HermesCronJobs | undefined {
  if (!toolsConfig || !Object.prototype.hasOwnProperty.call(toolsConfig, "cron")) return undefined;
  const value = toolsConfig.cron;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("tools.hermes.cron must be an object keyed by job id.");
  }
  for (const [jobId, job] of Object.entries(value)) {
    if (!job || typeof job !== "object" || Array.isArray(job)) {
      throw new Error(`tools.hermes.cron job "${jobId}" must be an object.`);
    }
    if (jobId.trim().length === 0 || /[\\/\u0000-\u001f\u007f]/.test(jobId)) {
      throw new Error(`tools.hermes.cron job id "${jobId}" must be a non-empty path-safe string.`);
    }
    assertNoLiteralCredentials(job, `tools.hermes.cron job "${jobId}"`);
  }
  return value as HermesCronJobs;
}

/**
 * Hermes Adapter write (RFC-0002):
<<<<<<< HEAD
 * - workspace: MEMORY.md / skills/<cat>/<name> / config.yaml mcp / cron (via tools.hermes.cron)
=======
 * - workspace: MEMORY.md / skills/<cat>/<name> / config.yaml mcp / tools.hermes.cron
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
 * - skill-plugin: plugin.yaml + __init__.py + flat skills/ (skills only)
 */
export async function write(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const kind = writeContext.artifactKind ?? "workspace";
  const cronJobs = readCronConfig(writeContext.toolsConfig);

  if (kind === "skill-plugin" || kind === "plugin") {
    if (cronJobs !== undefined) {
      throw new Error("Hermes cron is only supported for workspace Artifacts.");
    }
    return writeSkillPlugin(canonical, writeContext.artifactRoot, writeContext.pluginManifest);
  }
  if (kind === "compatible-bundle") {
    throw new Error(
      'Hermes does not use OpenClaw-style "compatible-bundle". ' +
        "Use --artifact skill-plugin (or plugin) for a thin skill pack, " +
        "or omit --artifact for workspace apply (skills + mcp).",
    );
  }
  if (kind !== "workspace" && kind !== "project") {
    throw new Error(
      `Hermes adapter does not support artifact kind "${kind}". Supported: workspace, skill-plugin.`,
    );
  }

  const result = writeCapabilities(
    {
      hooks: { read: () => undefined, write: () => [] },
      commands: { read: () => undefined, write: () => [] },
      agents: { read: () => undefined, write: () => [] },
      mcp: mcp(),
      skills: skills(),
    },
    canonical as unknown as Record<string, unknown>,
    writeContext.artifactRoot,
    TARGET,
  );

  if (canonical.context?.global) {
    result.push(
      ...context().write(
        writeContext.artifactRoot,
        { global: (canonical.context as { global?: string }).global ?? "" },
        TARGET,
      ),
    );
  }

<<<<<<< HEAD
  // Hermes cron is target-private (`tools.hermes.cron`), passed out-of-band
  // via `writeContext.toolsConfig` rather than on `CanonicalDocument`.
  const cronJobs = extractHermesCron(writeContext.toolsConfig);
  if (cronJobs !== undefined) {
    result.push(
      ...cron().write(writeContext.artifactRoot, cronJobs, TARGET, writeContext.scope),
    );
=======
  if (cronJobs !== undefined) {
    result.push(...cron().write(writeContext.artifactRoot, cronJobs, TARGET));
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  }

  return result;
}
