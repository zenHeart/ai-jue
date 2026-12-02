import path from "path";
import {
  computeMergedJson,
  hashArtifactContent,
  mergedJsonFile,
  warnWindowsPosixHooks,
  writeCapabilities,
} from "ai-jue-core";
import type {
  ApplyScope,
  ArtifactChange,
  CanonicalDocument,
  WriteContext as CoreWriteContext,
} from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import type { ArtifactKind } from "./capabilities/layout";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { writePluginManifest, type PluginManifest } from "./capabilities/manifest";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type WriteContext = CoreWriteContext;

const TARGET = "claude-code";

/** Merges `toolsConfig` into whichever ArtifactChange already targets `settingsPath`, or creates one. */
function mergeToolsConfig(
  changes: ArtifactChange[],
  root: string,
  settingsPath: string,
  toolsConfig: Record<string, unknown>,
  scope: ApplyScope,
): ArtifactChange[] {
  const relativePath = path.relative(root, settingsPath).split(path.sep).join("/");
  const existingIndex = changes.findIndex((change) => change.path === relativePath);
  if (existingIndex === -1) {
    const mapping = mergedJsonFile<Record<string, unknown>>({ filePath: () => settingsPath });
    return [...changes, ...mapping.write(root, toolsConfig, TARGET, scope)];
  }
  const existing = changes[existingIndex];
  const merged = computeMergedJson(JSON.parse(existing.content as string), toolsConfig);
  const finalRaw = JSON.stringify(merged, null, 2);
  const updated: ArtifactChange = {
    ...existing,
    content: finalRaw,
    afterHash: hashArtifactContent(finalRaw),
    ownedKeys: [...new Set([...(existing.ownedKeys ?? []), ...Object.keys(toolsConfig)])],
  };
  return [...changes.slice(0, existingIndex), updated, ...changes.slice(existingIndex + 1)];
}

/**
 * Computes the `ArtifactChange[]` needed to make a Claude Code project or
 * Plugin directory match `canonical`, without performing any I/O itself —
 * Core executes approved changes (per the Adapter/Core split frozen in
 * JUE-103's Extension Host). Each Capability's native shape is declared in
 * `./capabilities/*` and driven through the shared capability-mapping
 * engine; `context.global` is the one hand-written case, and only applies
 * to the `project` layout (a Plugin has no `context.global` concept).
 */
export async function write(canonical: CanonicalDocument, writeContext: WriteContext): Promise<ArtifactChange[]> {
  const artifactKind = (writeContext.artifactKind ?? "project") as ArtifactKind;
  const scope = writeContext.scope;
  const root = writeContext.artifactRoot;
  if (scope === "user" && artifactKind !== "project") {
    throw new Error(`Claude Code user apply scope requires artifactKind "project", received "${artifactKind}"`);
  }

  let changes = writeCapabilities(
    {
      rules: rules(artifactKind),
      commands: commands(artifactKind),
      agents: agents(artifactKind),
      skills: skills(artifactKind),
      hooks: hooks(artifactKind),
      mcp: mcp(scope),
    },
    canonical as Record<string, unknown>,
    root,
    TARGET,
    scope,
  );

  if (artifactKind === "project" && canonical.context?.global) {
    changes.push(...context(scope).write(root, canonical.context.global, TARGET, scope));
  }

  if (artifactKind === "project" && writeContext.toolsConfig && Object.keys(writeContext.toolsConfig).length > 0) {
    const settingsPath = path.join(root, ".claude", "settings.json");
    changes = mergeToolsConfig(changes, root, settingsPath, writeContext.toolsConfig, scope);
  }

  if (artifactKind === "plugin" && writeContext.pluginManifest) {
    changes.push(
      ...writePluginManifest(root, writeContext.pluginManifest as PluginManifest, TARGET),
    );
  }

  if (canonical.hooks) {
    warnWindowsPosixHooks(canonical.hooks, {
      target: TARGET,
      platform: writeContext.platform,
      language: writeContext.language,
      // Claude Code's native hook schema has no `commandWindows` field, so
      // `command` still runs on Windows even if Canonical carries one.
      supportsCommandWindows: false,
    });
  }

  return changes;
}
