import fs from 'fs';
import path from 'path';
import * as semver from 'semver';
import type { lockedPackages } from './frozen';
import {
  assertExtensionDefinition,
  CapabilityRegistry,
  bindAdapterConversions,
  type ArtifactTargetContext,
  type OwnedAdapterConversion,
  type Adapter,
  type ExtensionDefinition,
} from 'ai-jue-core';
import {
  readPackageManifest,
  resolvePackageEntry,
} from './package-resolver';

export interface ExtensionPackageIssue {
  code:
    | 'invalid-package-name'
    | 'package-name-mismatch'
    | 'invalid-package-version'
    | 'invalid-entry'
    | 'missing-entry'
    | 'missing-peer-dependency'
    | 'invalid-peer-range'
    | 'incompatible-peer-dependency';
  message: string;
}

export interface ResolvedExtensionPackage {
  packageJsonPath: string;
  packageDir: string;
  entryPath: string;
  name: string;
  version: string;
  peerRange: string | null;
  hostCoreVersion: string;
  compatible: boolean;
  issues: ExtensionPackageIssue[];
}

export class ExtensionPackageCompatibilityError extends Error {
  readonly exitCode = 2;

  constructor(readonly resolved: ResolvedExtensionPackage) {
    super(resolved.issues.map((issue) => issue.message).join('\n'));
    this.name = 'ExtensionPackageCompatibilityError';
  }
}

function resolveEntryRelativePath(packageJson: Record<string, unknown>): string | undefined {
  const exportsField = packageJson.exports;
  if (typeof exportsField === 'string') return exportsField;
  if (exportsField && typeof exportsField === 'object' && !Array.isArray(exportsField)) {
    const dotExport = (exportsField as Record<string, unknown>)['.'];
    if (typeof dotExport === 'string') return dotExport;
    if (dotExport && typeof dotExport === 'object') {
      const conditional = dotExport as Record<string, unknown>;
      const candidate = conditional.require ?? conditional.default ?? conditional.import;
      if (typeof candidate === 'string') return candidate;
    }
  }
  return typeof packageJson.main === 'string' ? packageJson.main : undefined;
}

function isLocalExtensionPath(selection: string): boolean {
  return path.isAbsolute(selection) || selection === '.' || selection === '..' ||
    /^\.\.?[\\/]/.test(selection);
}

function resolveExtensionLocation(
  pathOrPackage: string,
  baseDir: string,
): { packageJsonPath: string; manifest: Record<string, any>; resolvedEntryPath?: string } {
  if (isLocalExtensionPath(pathOrPackage)) {
    const packageJsonPath = path.join(path.resolve(baseDir, pathOrPackage), 'package.json');
    return { packageJsonPath, manifest: readPackageManifest(packageJsonPath) };
  }

  // Resolve only the package's public entry. Package `exports` intentionally
  // may hide package.json, so metadata discovery must not require a private
  // `./package.json` subpath export.
  const resolved = resolvePackageEntry(pathOrPackage, [baseDir, __dirname]);
  return {
    packageJsonPath: resolved.packageJsonPath,
    manifest: resolved.manifest,
    resolvedEntryPath: resolved.entryPath,
  };
}

function hostCoreVersion(): string {
  const resolved = resolvePackageEntry('ai-jue-core', [__dirname]);
  if (typeof resolved.manifest.version !== 'string' || !semver.valid(resolved.manifest.version)) {
    throw new Error('Host ai-jue-core package has an invalid version');
  }
  return resolved.manifest.version;
}

/**
 * Validates an Extension package's npm metadata without executing its entry:
 * `exports`/`main` must resolve to an existing file, and `peerDependencies`
 * must declare a compatible `ai-jue-core` range. This reuses npm's own
 * package.json fields (per the "no Jue-specific manifest" rule) instead of
 * inventing an Extension manifest.
 */
export function resolveExtensionPackage(
  pathOrPackage: string,
  baseDir: string = process.cwd(),
): ResolvedExtensionPackage {
  const { packageJsonPath, resolvedEntryPath, manifest: packageJson } = resolveExtensionLocation(pathOrPackage, baseDir);
  const packageDir = path.dirname(packageJsonPath);
  const issues: ExtensionPackageIssue[] = [];
  const name = typeof packageJson.name === 'string' ? packageJson.name : path.basename(packageDir);
  const version = typeof packageJson.version === 'string' ? packageJson.version : 'unknown';
  const actualHostCoreVersion = hostCoreVersion();

  // A directory label or a placeholder cannot identify the admitted provider.
  if (typeof packageJson.name !== 'string' || !name.trim() || name !== name.trim()) {
    issues.push({ code: 'invalid-package-name', message: 'Extension package.json must declare a nonempty package name' });
  } else if (!isLocalExtensionPath(pathOrPackage) && name !== pathOrPackage) {
    // Trust in a named installation must not silently authorize another provider.
    issues.push({ code: 'package-name-mismatch', message: `Extension package name mismatch: expected ${pathOrPackage}, resolved ${name}` });
  }
  if (typeof packageJson.version !== 'string' || !semver.valid(version) || version !== version.trim()) {
    issues.push({ code: 'invalid-package-version', message: 'Extension package.json must declare a concrete semantic version' });
  }

  const entryRelative = resolveEntryRelativePath(packageJson);
  let entryPath = resolvedEntryPath ?? '';
  if (!resolvedEntryPath && !entryRelative) {
    issues.push({ code: 'missing-entry', message: 'Extension package.json is missing `exports` or `main`' });
  } else if (!resolvedEntryPath && entryRelative) {
    entryPath = path.resolve(packageDir, entryRelative);
    if (!fs.existsSync(entryPath)) {
      issues.push({ code: 'missing-entry', message: `Resolved entry does not exist: ${entryPath}` });
    }
  }

  // The admitted package identity must own the executable entry, including
  // after resolving links. This is an entry boundary, not a sandbox.
  if (entryPath && !issues.some(issue => issue.code === 'missing-entry')) {
    const relative = path.relative(fs.realpathSync(packageDir), fs.realpathSync(entryPath));
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) ||
        path.isAbsolute(relative) || !fs.statSync(entryPath).isFile()) {
      issues.push({ code: 'invalid-entry', message: 'Extension entry must be a file inside its declared package' });
    }
  }

  const peerVersion = packageJson.peerDependencies?.['ai-jue-core'];
  const peerRange = typeof peerVersion === 'string' && peerVersion.trim()
    ? peerVersion.trim()
    : null;
  if (!peerRange) {
    issues.push({
      code: 'missing-peer-dependency',
      message: 'Extension package.json must declare peerDependencies["ai-jue-core"]',
    });
  } else if (!semver.validRange(peerRange)) {
    issues.push({
      code: 'invalid-peer-range',
      message: `Invalid Adapter compatibility range for ${name}@${version}: ai-jue-core@${peerRange}`,
    });
  } else if (!semver.satisfies(actualHostCoreVersion, peerRange)) {
    issues.push({
      code: 'incompatible-peer-dependency',
      message:
        `Incompatible Adapter: ${name}@${version}\n` +
        `Resolved from: ${packageDir}\n` +
        `Host: ai-jue-core@${actualHostCoreVersion}\n` +
        `Adapter requires: ai-jue-core@${peerRange}\n` +
        'Upgrade the selected Adapter before rerunning Jue.',
    });
  }

  return {
    packageJsonPath,
    packageDir,
    entryPath,
    name,
    version,
    peerRange,
    hostCoreVersion: actualHostCoreVersion,
    compatible: issues.length === 0,
    issues,
  };
}

export function assertExtensionPackageCompatible(
  resolved: ResolvedExtensionPackage,
): void {
  if (!resolved.compatible) {
    throw new ExtensionPackageCompatibilityError(resolved);
  }
}

function disallowedSideEffectMessage(api: string): string {
  return `Extension entry performed a disallowed side effect during import: ${api}`;
}

function guardMethod(target: Record<string, any> | undefined, method: string, restores: Array<() => void>): void {
  if (!target || typeof target[method] !== 'function') return;
  const original = target[method];
  target[method] = () => {
    throw new Error(disallowedSideEffectMessage(method));
  };
  restores.push(() => {
    target[method] = original;
  });
}

const FS_WRITE_METHODS = [
  'writeFile', 'writeFileSync', 'appendFile', 'appendFileSync',
  'unlink', 'unlinkSync', 'rm', 'rmSync', 'rmdir', 'rmdirSync',
  'mkdir', 'mkdirSync', 'rename', 'renameSync', 'chmod', 'chmodSync',
  'copyFile', 'copyFileSync',
];
const FS_PROMISES_WRITE_METHODS = [
  'writeFile', 'appendFile', 'unlink', 'rm', 'rmdir', 'mkdir', 'rename', 'chmod', 'copyFile',
];
const CHILD_PROCESS_METHODS = ['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync', 'fork'];

/**
 * Patches the process-global `fs`/`child_process`/`process.exit`/`fetch`
 * surfaces so a disallowed call during `fn()` throws instead of executing,
 * then restores every patch in `finally` regardless of outcome. This is
 * in-process guard-rail isolation — it blocks disallowed calls made through
 * the require chain, not CPU/memory exhaustion or a native addon bypassing
 * these modules entirely. A stronger OS/VM sandbox is tracked separately.
 */
function withImportGuards<T>(fn: () => T): T {
  const fsModule = require('fs') as typeof fs;
  const cp = require('child_process') as Record<string, any>;
  const restores: Array<() => void> = [];

  FS_WRITE_METHODS.forEach((method) => guardMethod(fsModule as any, method, restores));
  FS_PROMISES_WRITE_METHODS.forEach((method) => guardMethod(fsModule.promises as any, method, restores));
  CHILD_PROCESS_METHODS.forEach((method) => guardMethod(cp, method, restores));

  const originalExit = process.exit;
  process.exit = (() => {
    throw new Error(disallowedSideEffectMessage('process.exit'));
  }) as never;
  restores.push(() => {
    process.exit = originalExit;
  });

  const globalWithFetch = globalThis as { fetch?: typeof fetch };
  if (typeof globalWithFetch.fetch === 'function') {
    const originalFetch = globalWithFetch.fetch;
    globalWithFetch.fetch = (() => {
      throw new Error(disallowedSideEffectMessage('fetch'));
    }) as typeof fetch;
    restores.push(() => {
      globalWithFetch.fetch = originalFetch;
    });
  }

  try {
    return fn();
  } finally {
    restores.forEach((restore) => restore());
  }
}

/**
 * Loads an Extension entry's default export with import-time side effects
 * guarded, then validates it as an `ExtensionDefinition`. The require cache
 * entry is cleared before and after so repeated validation calls always
 * re-run the entry's top-level code.
 */
export function loadExtensionGuarded(entryPath: string): ExtensionDefinition {
  const resolvedPath = require.resolve(entryPath);
  delete require.cache[resolvedPath];
  let moduleExports: any;
  try {
    moduleExports = withImportGuards(() => require(resolvedPath));
  } finally {
    delete require.cache[resolvedPath];
  }
  const definition = moduleExports?.default;
  assertExtensionDefinition(definition);
  return definition;
}

/** Share owner identity without importing a fixture Extension a second time. */
export function capabilityEntries(
  pkg: Pick<ResolvedExtensionPackage, 'name' | 'version'>,
  definition: ExtensionDefinition,
) {
  const owner = `${pkg.name}@${pkg.version}`;
  return (definition.capabilities ?? []).map(registration => ({ registration, owner }));
}

/**
 * Builds the per-run Capability registry from explicitly trusted Extension
 * packages. Registry construction is deliberately separate from Adapter
 * selection so a capability-only Extension participates in bootstrap without
 * becoming an implicit target.
 */
const conversionSnapshots = new WeakMap<CapabilityRegistry, readonly OwnedAdapterConversion[]>();
// Only a registry bootstrapped from checked npm dependencies may replay
// conversions in frozen mode. Keep the exact package identity with that run.
const frozenPackages = new WeakMap<CapabilityRegistry, readonly ResolvedExtensionPackage[]>();

export function bindSelectedAdapterConversions(
  adapter: Adapter,
  selection: string,
  baseDir: string,
  context: ArtifactTargetContext,
  registry: CapabilityRegistry,
  frozen = false,
): Adapter {
  const entries = conversionSnapshots.get(registry) ?? [];
  if (!entries.length) return adapter;
  const target = resolveExtensionPackage(selection.split('#')[0], baseDir);
  assertExtensionPackageCompatible(target);
  if (frozen && entries.some(({ conversion }) =>
      conversion.adapterPackage === target.name && conversion.adapterId === adapter.id)) {
    const checked = frozenPackages.get(registry);
    if (!checked?.some(pkg => pkg.name === target.name && pkg.version === target.version &&
        pkg.packageDir === target.packageDir && pkg.entryPath === target.entryPath)) {
      throw new Error('Frozen conversion replay requires verified locked Extension packages; no target changes planned');
    }
  }
  return bindAdapterConversions(adapter, target, context, entries, registry);
}

/** Reuse the frozen installed-package check before executing an Extension entry. */
export function assertFrozenExtension(
  packageName: string, baseDir: string, resolved: ResolvedExtensionPackage,
  checkPackage: ReturnType<typeof lockedPackages>,
): void {
  const installed = resolvePackageEntry(packageName, [baseDir]);
  if (installed.packageDir !== resolved.packageDir || installed.entryPath !== resolved.entryPath)
    throw new Error('Frozen Extension must resolve to the installed package: ' + packageName);
  checkPackage(baseDir, packageName, installed.packageDir);
}

export function loadCapabilityRegistry(
  pathOrPackages: readonly string[],
  baseDir: string = process.cwd(),
  checkPackage?: ReturnType<typeof lockedPackages>,
): CapabilityRegistry {
  const entries = [];
  const conversions: OwnedAdapterConversion[] = [];
  const registered = new Set<string>();
  const resolvedPackages: ResolvedExtensionPackage[] = [];
  for (const pathOrPackage of pathOrPackages) {
    const selection = pathOrPackage.trim();
    if (!selection) continue;
    const separator = selection.indexOf('#');
    const packageName = separator > 0 ? selection.slice(0, separator) : selection;
    const resolved = resolveExtensionPackage(packageName, baseDir);
    assertExtensionPackageCompatible(resolved);
    if (checkPackage) assertFrozenExtension(packageName, baseDir, resolved, checkPackage);
    // Adapter selectors share a package's registrations. Separate installs must still conflict.
    const directory = fs.realpathSync(resolved.packageDir);
    if (registered.has(directory)) continue;
    registered.add(directory);
    resolvedPackages.push(resolved);
  }
  // Complete every package verification before importing any Extension.
  for (const resolved of resolvedPackages) {
    const definition = loadExtensionGuarded(resolved.entryPath);
    entries.push(...capabilityEntries(resolved, definition));
    for (const conversion of definition.conversions ?? []) {
      conversions.push({ conversion: Object.freeze({ ...conversion }), owner: `${resolved.name}@${resolved.version}` });
    }
  }
  const registry = new CapabilityRegistry(entries);
  conversionSnapshots.set(registry, Object.freeze(conversions));
  if (checkPackage) frozenPackages.set(registry, Object.freeze(resolvedPackages));
  return registry;
}

/**
 * Loads one Adapter from an Extension. A package with multiple Adapters must
 * be selected by its id or declared alias. The `package#adapter` selection
 * syntax is parsed by the CLI before this function is called.
 */
export function loadExtensionAdapterGuarded(entryPath: string, adapterId?: string): Adapter {
  const definition = loadExtensionGuarded(entryPath);
  if (definition.adapters.length === 1 && adapterId === undefined) {
    return definition.adapters[0];
  }
  if (!adapterId) {
    throw new Error(
      `Extension contains ${definition.adapters.length} Adapters; select one with package#adapterId ` +
        `(${definition.adapters.map((adapter) => adapter.id).join(', ')})`,
    );
  }
  const normalizedId = adapterId.toLowerCase();
  const adapter = definition.adapters.find((candidate) =>
    candidate.id === adapterId ||
    candidate.metadata?.aliases?.some((alias) => alias.toLowerCase() === normalizedId),
  );
  if (!adapter) {
    throw new Error(
      `Extension has no Adapter "${adapterId}"; available: ${definition.adapters
        .map((candidate) => candidate.id)
        .join(', ')}`,
    );
  }
  return adapter;
}

/**
 * Resolves and guarded-loads an Adapter selected by a package or
 * `package#adapterId` reference. This is the Host-side bridge used when one
 * Adapter composes another Artifact writer.
 */
export function loadAdapterSelection(
  selection: string,
  baseDir: string = process.cwd(),
): Adapter {
  return resolveAdapterProvider(selection, baseDir).adapter;
}

/** Keep provider identity tied to the exact package used for this read. */
export function resolveAdapterProvider(selection: string, baseDir: string) {
  const separator = selection.indexOf('#');
  const packageName = separator > 0 ? selection.slice(0, separator) : selection;
  const adapterId = separator > 0 ? selection.slice(separator + 1) : undefined;
  const resolved = resolveExtensionPackage(packageName, baseDir);
  assertExtensionPackageCompatible(resolved);
  return {
    adapter: loadExtensionAdapterGuarded(resolved.entryPath, adapterId),
    packageName: resolved.name, packageDir: resolved.packageDir,
  };
}
