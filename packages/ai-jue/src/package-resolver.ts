import fs from 'fs';
import path from 'path';

export type PackageManifest = Record<string, unknown>;

export interface ResolvedPackageManifest {
  packageJsonPath: string;
  packageDir: string;
  manifest: PackageManifest;
}

export interface ResolvedPackageEntry extends ResolvedPackageManifest {
  entryPath: string;
}

/** Reads a package manifest without executing the package entry. */
export function readPackageManifest(packageJsonPath: string): PackageManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  } catch (error: any) {
    if (error instanceof Error) {
      error.message = `Invalid package manifest at ${packageJsonPath}: ${error.message}`;
      throw error;
    }
    const wrapped = new Error(`Invalid package manifest at ${packageJsonPath}`);
    (wrapped as Error & { cause?: unknown }).cause = error;
    throw wrapped;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid package manifest at ${packageJsonPath}: expected an object`);
  }
  return parsed as PackageManifest;
}

/** Finds the nearest package.json that owns a resolved entry file. */
export function findOwningPackageJson(entryPath: string): string {
  let current = path.dirname(entryPath);
  while (true) {
    const candidate = path.join(current, 'package.json');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error(`Cannot find package.json owning Extension entry: ${entryPath}`);
    }
    current = parent;
  }
}

/** Resolves a package.json subpath using the caller's explicit search order. */
export function resolvePackageJsonPath(
  packageName: string,
  paths: readonly string[],
): string {
  return require.resolve(`${packageName}/package.json`, { paths: [...paths] });
}

/** Resolves and reads a package manifest without importing the package. */
export function resolvePackageManifest(
  packageName: string,
  paths: readonly string[],
): ResolvedPackageManifest {
  const packageJsonPath = resolvePackageJsonPath(packageName, paths);
  return {
    packageJsonPath,
    packageDir: path.dirname(packageJsonPath),
    manifest: readPackageManifest(packageJsonPath),
  };
}

/**
 * Resolves a package's public entry, then finds its owning manifest. This keeps
 * packages whose exports hide ./package.json discoverable without importing it.
 */
export function resolvePackageEntry(
  packageName: string,
  paths: readonly string[],
): ResolvedPackageEntry {
  const entryPath = require.resolve(packageName, { paths: [...paths] });
  const packageJsonPath = findOwningPackageJson(entryPath);
  return {
    entryPath,
    packageJsonPath,
    packageDir: path.dirname(packageJsonPath),
    manifest: readPackageManifest(packageJsonPath),
  };
}

export function canResolvePackageManifest(
  packageName: string,
  paths: readonly string[],
): boolean {
  try {
    resolvePackageJsonPath(packageName, paths);
    return true;
  } catch {
    return false;
  }
}
