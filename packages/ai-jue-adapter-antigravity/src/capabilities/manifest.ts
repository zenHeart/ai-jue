import path from "path";
import type { ArtifactChange } from "ai-jue-core";
import { mergedJsonFile } from "ai-jue-core";

export interface AntigravityPluginManifest {
  $schema?: string;
  name: string;
  displayName?: string;
  description?: string;
  version?: string;
  suggestedPrompts?: string[];
  author?: string | { name?: string; email?: string; url?: string };
  homepage?: string;
  repository?: string;
  license?: string;
  keywords?: string[];
  disabled?: boolean;
}

export function writeManifest(root: string, manifest: AntigravityPluginManifest, target: string): ArtifactChange[] {
  const pathForManifest = path.join(root, "plugin.json");
  return mergedJsonFile<AntigravityPluginManifest>({ filePath: () => pathForManifest }).write(root, {
    $schema: "https://antigravity.google/schemas/v1/plugin.json",
    version: "0.1.0",
    ...manifest,
  }, target, "project");
}
