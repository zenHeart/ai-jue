import fs from "fs";
import path from "path";
import { CanonicalDocumentSchema } from "ai-jue-core";
import type { Adapter } from "ai-jue-core";
import {
  ExtensionPackageIssue,
  loadExtensionGuarded,
  resolveExtensionPackage,
} from "../extension-loader";

export interface FixtureCheckResult {
  name: string;
  path: string;
  ok: boolean;
  error?: string;
  tools?: Record<string, Record<string, unknown>>;
}

/**
 * Runs `adapter.read()` against every immediate subdirectory of
 * `fixturesDir` and checks the result against `CanonicalDocumentSchema` —
 * the lightweight fixture check used by inspect.
 */
export async function runExtensionFixtureCheck(
  adapter: Adapter,
  fixturesDir: string,
): Promise<FixtureCheckResult[]> {
  const entries = fs
    .readdirSync(fixturesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const results: FixtureCheckResult[] = [];
  for (const entry of entries) {
    const fixturePath = path.join(fixturesDir, entry.name);
    try {
      const tools: Record<string, Record<string, unknown>> = {};
      const canonical = await adapter.read({ artifactRoot: fixturePath, scope: "project", tools });
      CanonicalDocumentSchema.parse(canonical);
      results.push({
        name: entry.name,
        path: fixturePath,
        ok: true,
        ...(Object.keys(tools).length > 0 ? { tools } : {}),
      });
    } catch (error: any) {
      results.push({ name: entry.name, path: fixturePath, ok: false, error: error.message });
    }
  }
  return results;
}

export interface ExtensionValidateResult {
  name: string;
  version: string;
  packageDir: string;
  packageJsonPath: string;
  entryPath: string;
  peerRange: string | null;
  hostCoreVersion: string;
  issues: ExtensionPackageIssue[];
  loaded: boolean;
  adapterIds: string[];
}

/**
 * Validates an Extension package's npm metadata (`exports`/`main`,
 * `peerDependencies`) without running its entry. With `load: true` and no
 * metadata issues, also loads the default export in a guarded import (see
 * `extension-loader.ts`) and validates it as an Adapter-bearing
 * ExtensionDefinition.
 */
export function runExtensionValidate(
  pathOrPackage: string,
  options: { load?: boolean; cwd?: string } = {},
): ExtensionValidateResult {
  const resolved = resolveExtensionPackage(pathOrPackage, options.cwd ?? process.cwd());
  const result: ExtensionValidateResult = {
    name: resolved.name,
    version: resolved.version,
    packageDir: resolved.packageDir,
    packageJsonPath: resolved.packageJsonPath,
    entryPath: resolved.entryPath,
    peerRange: resolved.peerRange,
    hostCoreVersion: resolved.hostCoreVersion,
    issues: resolved.issues,
    loaded: false,
    adapterIds: [],
  };

  if (options.load && resolved.issues.length === 0) {
    const definition = loadExtensionGuarded(resolved.entryPath);
    result.loaded = true;
    result.adapterIds = definition.adapters.map((adapter) => adapter.id);
  }

  return result;
}
