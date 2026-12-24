import fs from "fs";
import path from "path";
import * as glob from "glob";
import { hasNativeMarker } from "./discovery";
import type { Adapter } from "ai-jue-core";
import {
  assertExtensionPackageCompatible,
  loadExtensionGuarded,
  resolveExtensionPackage,
} from "./extension-loader";

/** Installation policy only; discovery and aliases come from Adapter metadata. */
export const BUILTIN_AUTO_INSTALL_ADAPTERS: ReadonlySet<string> = new Set([
  "ai-jue-adapter-claude",
  "ai-jue-adapter-codex",
  "ai-jue-adapter-hermes",
  "ai-jue-adapter-openclaw",
  "ai-jue-adapter-antigravity",
  "ai-jue-adapter-workbuddy",
]);

export interface AdapterCatalogEntry {
  packageName: string;
  packageDir: string;
  selectors: string[];
  adapters: Adapter[];
}

export interface AdapterCatalogLoadOptions {
  onError?: (packageName: string, error: unknown) => void;
}

function selectionFor(packageName: string, adapter: Adapter, adapterCount: number): string {
  return adapterCount === 1 ? packageName : `${packageName}#${adapter.id}`;
}

export function adapterPackageName(selection: string): string {
  const separator = selection.indexOf("#");
  return separator > 0 ? selection.slice(0, separator) : selection;
}

function preferredSelector(entry: AdapterCatalogEntry): string {
  return entry.selectors.find((selector) =>
    path.isAbsolute(selector) ||
    selector.startsWith(".") ||
    selector.includes("/") ||
    selector.includes("\\"),
  ) ?? entry.packageName;
}

function entryMatchesSelector(entry: AdapterCatalogEntry, selector: string): boolean {
  return entry.packageName === selector || entry.selectors.includes(selector);
}

function shortPackageName(packageName: string): string {
  const prefix = "ai-jue-adapter-";
  return packageName.startsWith(prefix) ? packageName.slice(prefix.length) : packageName;
}

export function adapterIdentityMatches(adapter: Adapter, token: string): boolean {
  const normalized = token.toLowerCase();
  return [
    adapter.id,
    adapter.metadata?.configKey,
    ...(adapter.metadata?.aliases ?? []),
  ].some((candidate) => candidate?.toLowerCase() === normalized);
}

function adapterMatches(adapter: Adapter, packageName: string, token: string): boolean {
  const normalized = token.toLowerCase();
  return normalized === packageName.toLowerCase() ||
    normalized === shortPackageName(packageName).toLowerCase() ||
    adapterIdentityMatches(adapter, token);
}

export class AdapterCatalog {
  constructor(readonly entries: AdapterCatalogEntry[]) {
    // Conflicts involve two loaded packages, so a per-package error handler cannot skip them.
    const owners = new Map<string, string>();
    for (const { packageName, adapters } of entries) {
      for (const { id } of adapters) {
        const key = id.toLowerCase();
        const owner = owners.get(key);
        if (owner) throw new Error(`Duplicate Adapter ID "${id}" in "${owner}" and "${packageName}"`);
        owners.set(key, packageName);
      }
    }
  }

  packageNames(): string[] {
    return this.entries.map((entry) => entry.packageName);
  }

  selections(): string[] {
    return this.entries.flatMap((entry) =>
      entry.adapters.map((adapter) =>
        selectionFor(preferredSelector(entry), adapter, entry.adapters.length),
      ),
    );
  }

  resolve(selection: string): string | undefined {
    const trimmed = selection.trim();
    if (!trimmed) return undefined;
    const separator = trimmed.indexOf("#");
    const packageName = separator > 0 ? trimmed.slice(0, separator) : trimmed;
    const adapterId = separator > 0 ? trimmed.slice(separator + 1) : undefined;
    const exactEntry = this.entries.find((entry) => entryMatchesSelector(entry, packageName));
    if (exactEntry) {
      const selector = preferredSelector(exactEntry);
      if (!adapterId) {
        if (exactEntry.adapters.length === 1) return selector;
        if (exactEntry.adapters.length === 0) return undefined;
        throw new Error(
          `Extension "${packageName}" contains multiple Adapters; select one with package#adapterId`,
        );
      }
      const adapter = exactEntry.adapters.find((candidate) =>
        adapterIdentityMatches(candidate, adapterId),
      );
      return adapter ? selectionFor(selector, adapter, exactEntry.adapters.length) : undefined;
    }

    if (adapterId) return undefined;
    const matches = this.entries.flatMap((entry) =>
      entry.adapters
        .filter((adapter) =>
          adapterMatches(adapter, entry.packageName, trimmed) ||
          entry.selectors.some((selector) => selector.toLowerCase() === trimmed.toLowerCase()),
        )
        .map((adapter) =>
          selectionFor(preferredSelector(entry), adapter, entry.adapters.length),
        ),
    );
    if (matches.length > 1) {
      throw new Error(`Adapter selection "${trimmed}" is ambiguous: ${matches.join(", ")}`);
    }
    return matches[0];
  }

  resolveAdapter(selection: string): Adapter | undefined {
    const resolved = this.resolve(selection);
    if (!resolved) return undefined;
    const selector = adapterPackageName(resolved);
    const entry = this.entries.find((candidate) => entryMatchesSelector(candidate, selector));
    if (!entry) return undefined;
    if (entry.adapters.length === 1) return entry.adapters[0];
    const adapterId = resolved.slice(selector.length + 1);
    return entry.adapters.find((adapter) => adapter.id === adapterId);
  }

  canonicalSelection(selection: string): string | undefined {
    const adapter = this.resolveAdapter(selection);
    if (!adapter) return undefined;
    const entry = this.entries.find((candidate) => candidate.adapters.includes(adapter));
    return entry ? selectionFor(entry.packageName, adapter, entry.adapters.length) : undefined;
  }

  detect(cwd: string): string[] {
    return this.entries.flatMap((entry) =>
      entry.adapters
        .filter((adapter) => hasNativeMarker(cwd, adapter.metadata?.discovery ?? []))
        .map((adapter) =>
          selectionFor(preferredSelector(entry), adapter, entry.adapters.length),
        ),
    );
  }
}

function canResolvePackage(packageName: string, baseDir: string): boolean {
  try {
    resolveExtensionPackage(packageName, baseDir);
    return true;
  } catch {
    return false;
  }
}

export function loadAdapterCatalog(
  packageNames: readonly string[],
  baseDir: string = process.cwd(),
  options: AdapterCatalogLoadOptions = {},
): AdapterCatalog {
  const entries: AdapterCatalogEntry[] = [];
  const packages = new Map<string, {
    resolved: ReturnType<typeof resolveExtensionPackage>;
    directory: string;
    selectors: string[];
  }>();
  // Resolve the complete selection before importing any Extension. A conflict
  // between package identities is not an optional per-package load failure.
  for (const packageName of [...new Set(packageNames)]) {
    let resolved: ReturnType<typeof resolveExtensionPackage>;
    let directory: string;
    try {
      resolved = resolveExtensionPackage(packageName, baseDir);
      assertExtensionPackageCompatible(resolved);
      directory = fs.realpathSync(resolved.packageDir);
    } catch (error) {
      if (!options.onError) throw error;
      options.onError(packageName, error);
      continue;
    }
    const existing = packages.get(resolved.name);
    if (existing) {
      if (existing.directory !== directory) {
        throw new Error(`Conflicting Extension package identity "${resolved.name}": "${existing.selectors[0]}" and "${packageName}" resolve to distinct installations`);
      }
      existing.selectors.push(packageName);
      continue;
    }
    packages.set(resolved.name, { resolved, directory, selectors: [packageName] });
  }
  for (const { resolved, selectors } of packages.values()) {
    try {
      const definition = loadExtensionGuarded(resolved.entryPath);
      entries.push({
        packageName: resolved.name,
        packageDir: resolved.packageDir,
        selectors,
        adapters: definition.adapters,
      });
    } catch (error) {
      if (!options.onError) throw error;
      for (const selector of selectors) options.onError(selector, error);
    }
  }
  return new AdapterCatalog(entries);
}

export async function findAdapterPackageNames(cwd: string = process.cwd()): Promise<string[]> {
  const options = { cwd, realpath: true as const };
  const [monorepoAdapters, installedAdapters] = await Promise.all([
    glob.glob("packages/ai-jue-adapter-*/package.json", options),
    glob.glob("**/node_modules/ai-jue-adapter-*/package.json", options),
  ]);
  const packageNames: string[] = [];
  for (const packageJsonPath of [...new Set([...monorepoAdapters, ...installedAdapters])]) {
    try {
      const packageJson = JSON.parse(await fs.promises.readFile(packageJsonPath, "utf8"));
      if (typeof packageJson.name === "string" && packageJson.name) {
        packageNames.push(packageJson.name);
      }
    } catch {
      // An unreadable package cannot participate in discovery; explicit selection
      // still surfaces the package error when it is loaded.
    }
  }
  return [...new Set(packageNames)].sort();
}

function packageCandidates(selection: string): string[] {
  const packageName = adapterPackageName(selection);
  if (
    path.isAbsolute(packageName) ||
    packageName.startsWith(".") ||
    packageName.startsWith("@") ||
    packageName.startsWith("ai-jue-adapter-") ||
    packageName.includes("/") ||
    packageName.includes("\\")
  ) {
    return [packageName];
  }
  return [`ai-jue-adapter-${packageName.toLowerCase()}`];
}

/**
 * Resolves package names and conventional short names without importing an
 * Extension. Metadata aliases are resolved later against a trusted catalog.
 */
export function resolveAdapterAlias(name: string, baseDir: string = process.cwd()): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  const separator = trimmed.indexOf("#");
  const packageName = separator > 0 ? trimmed.slice(0, separator) : trimmed;
  const adapterSuffix = separator > 0 ? trimmed.slice(separator) : "";
  const candidate = packageCandidates(packageName).find((entry) =>
    canResolvePackage(entry, baseDir) || BUILTIN_AUTO_INSTALL_ADAPTERS.has(entry),
  );
  if (candidate) return `${candidate}${adapterSuffix}`;
  return trimmed;
}
