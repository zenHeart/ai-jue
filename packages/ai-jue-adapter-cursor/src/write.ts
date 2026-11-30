import { writeCapabilities } from "ai-jue-core";
import type {
  ArtifactChange,
  CanonicalDocument,
  WriteContext as CoreWriteContext,
} from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { writeCursorTools, type CursorToolsConfig } from "./capabilities/cursor-tools";
import { hooks } from "./capabilities/hooks";
import type { CursorArtifactKind } from "./capabilities/layout";
import { writePluginManifest, type CursorPluginManifest } from "./capabilities/manifest";
import {
  writeMarketplaceManifest,
  type CursorMarketplaceManifest,
} from "./capabilities/marketplace";
import { mcp } from "./capabilities/mcp";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type WriteContext = CoreWriteContext;

const TARGET = "cursor";

function resolveWarningLanguage(contextLanguage?: string): "zh" | "en" {
  const raw =
    contextLanguage ||
    process.env.AI_JUE_LANG ||
    process.env.LANG ||
    process.env.LANGUAGE ||
    "en";
  return raw.trim().toLowerCase().startsWith("zh") ? "zh" : "en";
}

function formatPluginDroppedWarning(
  dropped: string[],
  language: "zh" | "en",
): string {
  if (language === "zh") {
    return (
      `[ai-jue] cursor plugin 布局不写入 ${dropped.join("、")}；` +
      "这些产物属于 project 布局（.cursor/），请在 project 布局下执行 apply。"
    );
  }
  return (
    `[ai-jue] cursor plugin layout does not write ${dropped.join(", ")}; ` +
    "these artifacts belong to the project layout (.cursor/), please run apply in project layout."
  );
}

export async function write(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const artifactKind = (writeContext.artifactKind ?? "project") as CursorArtifactKind;
  const toolsConfig = writeContext.toolsConfig as CursorToolsConfig | undefined;

  if (writeContext.scope === "user") {
    const unsupported = [
      canonical.context?.global ? "context.global" : null,
      canonical.rules ? "rules" : null,
      canonical.commands ? "commands" : null,
      canonical.skills ? "skills" : null,
      canonical.agents ? "agents" : null,
      canonical.hooks ? "hooks" : null,
      toolsConfig ? "tools.cursor" : null,
    ].filter((key): key is string => key !== null);
    if (unsupported.length > 0) {
      throw new Error(
        `Cursor user scope currently supports MCP only; received ${unsupported.join(", ")}.`,
      );
    }
  }

  const changes = writeCapabilities(
    writeContext.scope === "user"
      ? { mcp: mcp("project", "user") }
      : {
          rules: rules(artifactKind),
          commands: commands(artifactKind),
          skills: skills(artifactKind),
          agents: agents(artifactKind),
          hooks: hooks(artifactKind),
          mcp: mcp(artifactKind, writeContext.scope),
        },
    canonical as unknown as Record<string, unknown>,
    writeContext.artifactRoot,
    TARGET,
    writeContext.scope,
  );

  if (artifactKind === "project" && writeContext.scope === "project") {
    if (canonical.context?.global) {
      changes.push(
        ...context().write(writeContext.artifactRoot, canonical.context.global, TARGET),
      );
    }
    changes.push(
      ...writeCursorTools(
        writeContext.artifactRoot,
        TARGET,
        toolsConfig,
      ),
    );
  } else {
    // 失败显式化:plugin 布局不产生 AGENTS.md / .cursorignore / settings.json,
    // 若 canonical 携带这些内容则显式警告,禁止静默丢弃。
    const hasProjectTools = toolsConfig
      ? Object.keys(toolsConfig).some((key) => !["marketplace", "pluginManifest"].includes(key))
      : false;
    const dropped = [
      canonical.context?.global ? "context.global" : null,
      hasProjectTools ? "tools.cursor" : null,
    ].filter((s): s is string => s !== null);
    if (dropped.length > 0) {
      console.warn(
        formatPluginDroppedWarning(
          dropped,
          resolveWarningLanguage(writeContext.language),
        ),
      );
    }
  }

  if (artifactKind === "plugin" && writeContext.pluginManifest) {
    changes.push(
      ...writePluginManifest(
        writeContext.artifactRoot,
        writeContext.pluginManifest as CursorPluginManifest,
        TARGET,
      ),
    );
  }

  if (toolsConfig?.marketplace) {
    changes.push(
      ...writeMarketplaceManifest(
        writeContext.artifactRoot,
        toolsConfig.marketplace as CursorMarketplaceManifest,
        TARGET,
      ),
    );
  }

  return changes;
}
