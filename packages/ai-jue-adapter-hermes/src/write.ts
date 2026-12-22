import { scopedArtifactKind, writeCapabilities } from "ai-jue-core";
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
import { hermesRoot } from "./capabilities/layout";

export type WriteContext = CoreWriteContext;

const TARGET = "hermes";

/**
 * Hermes Adapter write (RFC-0002):
 * - workspace: MEMORY.md / skills/<cat>/<name> / config.yaml mcp / cron (via tools.hermes.cron)
 * - skill-plugin: plugin.yaml + __init__.py + flat skills/ (skills only)
 */
export async function write(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const kind = writeContext.artifactKind === "project" ? "workspace"
    : scopedArtifactKind(writeContext, "workspace") ?? "workspace";

  if (kind === "skill-plugin" || kind === "plugin") {
    if (extractHermesCron(writeContext.toolsConfig) !== undefined) {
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
  if (kind !== "workspace") {
    throw new Error(
      `Hermes adapter does not support artifact kind "${kind}". Supported: workspace, skill-plugin.`,
    );
  }

  const root = hermesRoot(writeContext.artifactRoot, writeContext.scope);
  const result = writeCapabilities(
    writeContext.scope === "user"
      ? {
          mcp: mcp(),
          skills: skills(),
        }
      : {
          hooks: { read: () => undefined, write: () => [] },
          commands: { read: () => undefined, write: () => [] },
          agents: { read: () => undefined, write: () => [] },
          mcp: mcp(),
          skills: skills(),
        },
    canonical as unknown as Record<string, unknown>,
    root,
    TARGET,
    writeContext.scope,
  );

  if (canonical.context?.global) {
    result.push(
      ...context(writeContext.scope).write(
        root,
        { global: (canonical.context as { global?: string }).global ?? "" },
        TARGET,
      ),
    );
  }

  // Hermes cron is target-private (`tools.hermes.cron`), passed out-of-band
  // via `writeContext.toolsConfig` rather than on `CanonicalDocument`.
  const cronJobs = extractHermesCron(writeContext.toolsConfig);
  if (cronJobs !== undefined) {
    result.push(
      ...cron().write(root, cronJobs, TARGET, writeContext.scope),
    );
  }

  if (writeContext.scope === "user") {
    return result.map((change) => ({
      ...change,
      scope: "user",
      path: `.hermes/${change.path}`,
    }));
  }
  return result;
}
