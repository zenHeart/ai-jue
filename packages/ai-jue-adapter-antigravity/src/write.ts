import fs from "fs";
import path from "path";
import type { ArtifactChange, CanonicalDocument, WriteContext as CoreWriteContext } from "ai-jue-core";
import { warnWindowsPosixHooks, writeCapabilities } from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { context } from "./capabilities/context";
import { detectArtifactKind, type AntigravityArtifactKind } from "./capabilities/layout";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { writeManifest, type AntigravityPluginManifest } from "./capabilities/manifest";
import { rules } from "./capabilities/rules";
import { skills } from "./capabilities/skills";

export type WriteContext = CoreWriteContext;
const TARGET = "antigravity";

function commandSkills(canonical: CanonicalDocument): Record<string, unknown> {
  const result = { ...(canonical.skills ?? {}) } as Record<string, unknown>;
  for (const [name, command] of Object.entries(canonical.commands ?? {})) {
    if (result[name] !== undefined) throw new Error(`Antigravity command "${name}" conflicts with a skill of the same name.`);
    const entry = command as Record<string, unknown>;
    result[name] = {
      name,
      description: entry.description ?? `Command: ${name}`,
      content: entry.content ?? entry.prompt,
      prompt: entry.prompt ?? entry.content,
    };
  }
  return result;
}

export async function write(canonical: CanonicalDocument, writeContext: WriteContext): Promise<ArtifactChange[]> {
  const artifactKind = (writeContext.artifactKind ?? detectArtifactKind(writeContext.artifactRoot) ?? "project") as AntigravityArtifactKind;
  if (artifactKind === "plugin" && writeContext.scope === "user") {
    throw new Error("Antigravity Plugin artifacts are project-scoped; use a project apply for plugin output.");
  }
  if (artifactKind === "plugin" && canonical.context?.global) {
    throw new Error("Antigravity Plugin artifacts do not include context.global; use a project artifact for AGENTS.md.");
  }
  const scope = artifactKind === "plugin" ? "project" : writeContext.scope;
  const canonicalForWrite: Record<string, unknown> = { ...canonical };
  if (canonical.skills !== undefined || canonical.commands !== undefined) {
    canonicalForWrite.skills = commandSkills(canonical);
  }
  const changes = writeCapabilities(
    {
      rules: rules(artifactKind, scope),
      skills: skills(artifactKind, scope),
      agents: agents(artifactKind, scope),
      hooks: hooks(artifactKind, scope),
      mcp: mcp(artifactKind, scope),
    },
    canonicalForWrite,
    writeContext.artifactRoot,
    TARGET,
    scope,
  );
  if (artifactKind !== "plugin" && canonical.context?.global !== undefined) {
    changes.push(...context(scope).write(writeContext.artifactRoot, canonical.context, TARGET, scope));
  }
  if (artifactKind === "plugin") {
    let manifest = writeContext.pluginManifest as AntigravityPluginManifest | undefined;
    const existingPath = path.join(writeContext.artifactRoot, "plugin.json");
    if (!manifest && fs.existsSync(existingPath)) {
      manifest = JSON.parse(fs.readFileSync(existingPath, "utf8")) as AntigravityPluginManifest;
    }
    if (!manifest?.name) {
      throw new Error(`Antigravity Plugin requires tools.antigravity.pluginManifest.name or ${existingPath}.`);
    }
    changes.push(...writeManifest(writeContext.artifactRoot, manifest, TARGET));
  }
  if (canonical.hooks) {
    warnWindowsPosixHooks(canonical.hooks, {
      target: TARGET,
      platform: writeContext.platform,
      language: writeContext.language,
      supportsCommandWindows: false,
    });
  }
  return changes;
}
