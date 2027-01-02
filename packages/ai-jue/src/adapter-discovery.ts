import fs from "fs";
import path from "path";
import * as glob from "glob";
import { hasNativeMarker } from "./discovery";
import type { Adapter } from "ai-jue-core";
import type { lockedPackages } from "./frozen";
import {
  assertExtensionPackageCompatible,
  assertFrozenExtension,
  loadExtensionGuarded,
  resolveExtensionPackage,
} from "./extension-loader";

import { BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap } from "./builtin-adapter-bootstrap";

/** Default installation requires explicit distribution policy, not merely discovery metadata. */
export const BUILTIN_AUTO_INSTALL_ADAPTERS: ReadonlySet<string> = new Set(
  BUILTIN_ADAPTER_BOOTSTRAP.filter((entry) => entry.autoInstall).map((entry) => entry.packageName),
);

export interface AdapterCatalogEntry {
  packageName: string;
  packageDir: string;
  selectors: string[];
  adapters: Adapter[];
}

export interface AdapterCatalogLoadOptions {
  checkPackage?: ReturnType<typeof lockedPackages>;
  onError?: (packageName: string, error: unknown) => void;
  /** Only an explicitly ordered composition may opt into last-wins diagnostics. */
  onConflict?: (message: string) => void;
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
    adapterIdentityMatches(adapter, token);
}

export class AdapterCatalog {
  private readonly owners = new Map<string, AdapterCatalogEntry>();

  constructor(readonly entries: AdapterCatalogEntry[], onConflict?: (message: string) => void) {
    // A package's own duplicate IDs are malformed registrations, even in an ordered composition.
    for (const entry of entries) {
      const { packageName, adapters } = entry;
      const registered = new Set<string>();
      for (const adapter of adapters) {
        const { id } = adapter;
        const key = id.toLowerCase();
        if (registered.has(key)) throw new Error(`Duplicate Adapter ID "${id}" in "${packageName}"`);
        registered.add(key);
        const owner = this.owners.get(key);
        if (owner) {
          if (!onConflict || owner.packageName === packageName) {
            throw new Error(`Duplicate Adapter ID "${id}" in "${owner.packageName}" and "${packageName}"`);
          }
          onConflict(`adapter conflict: "${id}" from "${packageName}" overrides "${owner.packageName}"`);
        }
        this.owners.set(key, entry);
      }
    }
  }

  private isActive(entry: AdapterCatalogEntry, adapter: Adapter): boolean {
    return this.owners.get(adapter.id.toLowerCase()) === entry;
  }

  private assertActive(entry: AdapterCatalogEntry, adapter: Adapter, selection: string): void {
    if (!this.isActive(entry, adapter)) {
      throw new Error(`Adapter selection "${selection}" is shadowed by explicit composition`);
    }
  }

  packageNames(): string[] {
    return this.entries.map((entry) => entry.packageName);
  }

  selections(): string[] {
    return this.entries.flatMap((entry) =>
      entry.adapters.filter(adapter => this.isActive(entry, adapter)).map((adapter) =>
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
        if (exactEntry.adapters.length === 1) {
          this.assertActive(exactEntry, exactEntry.adapters[0], trimmed);
          return selector;
        }
        if (exactEntry.adapters.length === 0) return undefined;
        throw new Error(
          `Extension "${packageName}" contains multiple Adapters; select one with package#adapterId`,
        );
      }
      const adapter = exactEntry.adapters.find((candidate) =>
        adapterIdentityMatches(candidate, adapterId),
      );
      if (!adapter) return undefined;
      this.assertActive(exactEntry, adapter, trimmed);
      return selectionFor(selector, adapter, exactEntry.adapters.length);
    }

    if (adapterId) return undefined;
    const candidates = this.entries.flatMap((entry) =>
      entry.adapters
        .filter((adapter) =>
          adapterMatches(adapter, entry.packageName, trimmed) ||
          entry.selectors.some((selector) => selector.toLowerCase() === trimmed.toLowerCase()),
        )
        .map(adapter => ({ entry, adapter })),
    );
    const matches = candidates.filter(({ entry, adapter }) => this.isActive(entry, adapter))
      .map(({ entry, adapter }) => selectionFor(preferredSelector(entry), adapter, entry.adapters.length));
    if (matches.length === 0 && candidates.length) this.assertActive(candidates[0].entry, candidates[0].adapter, trimmed);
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

  /** Ownership follows the selected package, not the identity of a re-exported object. */
  resolveEntry(selection: string): AdapterCatalogEntry | undefined {
    const adapter = this.resolveAdapter(selection);
    return adapter ? this.owners.get(adapter.id.toLowerCase()) : undefined;
  }

  canonicalSelection(selection: string): string | undefined {
    const adapter = this.resolveAdapter(selection);
    if (!adapter) return undefined;
    const entry = this.owners.get(adapter.id.toLowerCase());
    return entry ? selectionFor(entry.packageName, adapter, entry.adapters.length) : undefined;
  }

  detect(cwd: string): string[] {
    return this.entries.flatMap((entry) =>
      entry.adapters
        .filter((adapter) => this.isActive(entry, adapter) && hasNativeMarker(cwd, adapter.metadata?.discovery ?? []))
        .map((adapter) =>
          selectionFor(preferredSelector(entry), adapter, entry.adapters.length),
        ),
    );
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
      if (options.checkPackage) assertFrozenExtension(packageName, baseDir, resolved, options.checkPackage);
      directory = fs.realpathSync(resolved.packageDir);
    } catch (error) {
      if (options.checkPackage || !options.onError) throw error;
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
      if (options.checkPackage || !options.onError) throw error;
      for (const selector of selectors) options.onError(selector, error);
    }
  }
  return new AdapterCatalog(entries, options.onConflict);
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

/**
 * Resolve default-install short names from declared inventory identities without
 * importing an Extension. Other aliases must come from the trusted catalog.
 * Ambiguous identities never select a package implicitly.
 */
export function resolveAdapterAlias(
  name: string,
  _baseDir: string = process.cwd(),
  composition: readonly BuiltinAdapterBootstrap[] = BUILTIN_ADAPTER_BOOTSTRAP,
): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  const separator = trimmed.indexOf("#");
  const packageName = separator > 0 ? trimmed.slice(0, separator) : trimmed;
  const adapterSuffix = separator > 0 ? trimmed.slice(separator) : "";
  if (composition.some((entry) => entry.packageName === packageName)) return trimmed;
  const matches = new Set(composition
    .filter((entry) => entry.inventoryId.toLowerCase() === packageName.toLowerCase())
    .map((entry) => entry.packageName));
  if (matches.size === 1) return `${[...matches][0]}${adapterSuffix}`;
  return trimmed;
}
