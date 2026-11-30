import path from "path";
import { mergedJsonFile } from "ai-jue-core";
import type { ArtifactChange } from "ai-jue-core";

export interface CursorMarketplacePlugin {
  name: string;
  source: string | { path: string; [key: string]: unknown };
  description?: string;
  [key: string]: unknown;
}

export interface CursorMarketplaceManifest {
  name: string;
  owner: { name: string; email?: string };
  metadata?: {
    description?: string;
    version?: string;
    pluginRoot?: string;
    [key: string]: unknown;
  };
  plugins: CursorMarketplacePlugin[];
  [key: string]: unknown;
}

const KEBAB_NAME = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Cursor marketplace ${field} must be a non-empty string.`);
  }
}

function assertRelativeSource(value: string, field: string): void {
  if (
    path.isAbsolute(value) ||
    /^[A-Za-z]:[\\/]/.test(value) ||
    value.startsWith("/") ||
    value.startsWith("\\") ||
    value.split(/[\\/]+/).includes("..")
  ) {
    throw new Error(`Cursor marketplace ${field} must be a relative path.`);
  }
}

function sourcePath(value: CursorMarketplacePlugin["source"], field: string): string {
  if (typeof value === "string") {
    assertNonEmptyString(value, field);
    return value;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Cursor marketplace ${field} must be a path string or object.`);
  }
  assertNonEmptyString(value.path, `${field}.path`);
  return value.path;
}

function validateMarketplace(manifest: CursorMarketplaceManifest): void {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("Cursor marketplace must be an object.");
  }
  assertNonEmptyString(manifest.name, "name");
  if (!KEBAB_NAME.test(manifest.name)) {
    throw new Error("Cursor marketplace name must be kebab-case.");
  }
  if (!manifest.owner || typeof manifest.owner !== "object" || Array.isArray(manifest.owner)) {
    throw new Error("Cursor marketplace owner must be an object.");
  }
  assertNonEmptyString(manifest.owner.name, "owner.name");
  if (!Array.isArray(manifest.plugins) || manifest.plugins.length === 0) {
    throw new Error("Cursor marketplace plugins must be a non-empty array.");
  }
  if (manifest.metadata?.pluginRoot !== undefined) {
    assertNonEmptyString(manifest.metadata.pluginRoot, "metadata.pluginRoot");
    assertRelativeSource(manifest.metadata.pluginRoot, "metadata.pluginRoot");
  }
  manifest.plugins.forEach((plugin, index) => {
    if (!plugin || typeof plugin !== "object" || Array.isArray(plugin)) {
      throw new Error(`Cursor marketplace plugins[${index}] must be an object.`);
    }
    assertNonEmptyString(plugin.name, `plugins[${index}].name`);
    if (!KEBAB_NAME.test(plugin.name)) {
      throw new Error(`Cursor marketplace plugins[${index}].name must be kebab-case.`);
    }
    const source = sourcePath(plugin.source, `plugins[${index}].source`);
    assertRelativeSource(source, `plugins[${index}].source`);
  });
  const names = manifest.plugins.map((plugin) => plugin.name);
  if (new Set(names).size !== names.length) {
    throw new Error("Cursor marketplace plugin names must be unique.");
  }
  const serialized = JSON.stringify(manifest);
  if (Buffer.byteLength(serialized, "utf8") > 10 * 1024 * 1024) {
    throw new Error("Cursor marketplace manifest must be 10 MB or smaller.");
  }
}

/** `.cursor-plugin/marketplace.json` for Cursor multi-plugin repositories. */
export function writeMarketplaceManifest(
  root: string,
  manifest: CursorMarketplaceManifest,
  target: string,
): ArtifactChange[] {
  validateMarketplace(manifest);
  const mapping = mergedJsonFile<CursorMarketplaceManifest>({
    filePath: (artifactRoot) => path.join(artifactRoot, ".cursor-plugin", "marketplace.json"),
  });
  return mapping.write(root, manifest, target);
}
