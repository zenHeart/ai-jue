import fs from 'fs';
import path from 'path';

export type PathSafetyErrorCode =
  | 'absolute-path'
  | 'path-escape'
  | 'dangling-symlink'
  | 'symlink-escape'
  | 'symlink';

export class PathSafetyError extends Error {
  constructor(
    readonly code: PathSafetyErrorCode,
    readonly root: string,
    readonly relativePath: string,
  ) {
    super(`${code}: ${relativePath}`);
    this.name = 'PathSafetyError';
  }
}

export interface ResolvePathWithinRootOptions {
  /** Allow the root itself. Defaults to false for file-like paths. */
  allowRoot?: boolean;
  /** Reject every symlink segment, including the final selected path. */
  rejectSymlinks?: boolean;
}

export function isWithinRoot(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative === '' ||
    (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

export function assertSafeRelativePath(value: unknown, label = 'Path'): asserts value is string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  if (
    path.isAbsolute(value) ||
    path.win32.isAbsolute(value) ||
    /^[A-Za-z]:/.test(value) ||
    value.includes('\0') ||
    value.split(/[\\/]/).includes('..')
  ) {
    throw new Error(`${label} must be a safe relative path: ${value}`);
  }
}

function canonicalizeRoot(root: string): string {
  let current = path.resolve(root);
  const missing: string[] = [];
  while (true) {
    try {
      const stat = fs.lstatSync(current);
      let real: string;
      try {
        real = fs.realpathSync(current);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw new PathSafetyError('dangling-symlink', root, '');
        }
        throw error;
      }
      if (!stat.isSymbolicLink() && !fs.statSync(real).isDirectory()) {
        throw new Error('Path safety root must be a directory');
      }
      return path.join(real, ...missing.reverse());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

/**
 * Resolves a root-relative path and rejects lexical escapes plus symlink
 * escapes through any existing segment. The returned path is based on the
 * canonical root so callers never accidentally write through a root symlink.
 */
export function resolvePathWithinRoot(
  root: string,
  relativePath: string,
  options: ResolvePathWithinRootOptions = {},
): string {
  try {
    assertSafeRelativePath(relativePath);
  } catch {
    throw new PathSafetyError(
      path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) || /^[A-Za-z]:/.test(relativePath)
        ? 'absolute-path'
        : 'path-escape',
      root,
      relativePath,
    );
  }

  const resolvedRoot = path.resolve(root);
  const lexicalTarget = path.resolve(resolvedRoot, relativePath);
  if (!isWithinRoot(resolvedRoot, lexicalTarget) ||
      (!options.allowRoot && lexicalTarget === resolvedRoot)) {
    throw new PathSafetyError('path-escape', root, relativePath);
  }

  if (options.rejectSymlinks) {
    try {
      if (fs.lstatSync(resolvedRoot).isSymbolicLink()) {
        throw new PathSafetyError('symlink', root, '');
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  const realRoot = canonicalizeRoot(resolvedRoot);
  const absolute = path.resolve(realRoot, relativePath);
  if (!isWithinRoot(realRoot, absolute)) {
    throw new PathSafetyError('path-escape', root, relativePath);
  }

  let candidate = realRoot;
  for (const segment of path.relative(realRoot, absolute).split(path.sep).filter(Boolean)) {
    candidate = path.join(candidate, segment);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(candidate);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') break;
      throw error;
    }
    if (!stat.isSymbolicLink()) continue;
    if (options.rejectSymlinks) {
      throw new PathSafetyError('symlink', root, relativePath);
    }

    let realCandidate: string;
    try {
      realCandidate = fs.realpathSync(candidate);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new PathSafetyError('dangling-symlink', root, relativePath);
      }
      throw error;
    }
    if (!isWithinRoot(realRoot, realCandidate)) {
      throw new PathSafetyError('symlink-escape', root, relativePath);
    }
  }

  if (!options.allowRoot && fs.existsSync(absolute)) {
    const finalReal = fs.realpathSync(absolute);
    if (finalReal === realRoot) {
      throw new PathSafetyError('path-escape', root, relativePath);
    }
  }

  return absolute;
}

/** Rejects every symlink beneath a source tree so locks stay portable. */
export function assertNoSymlinks(root: string): void {
  const resolvedRoot = path.resolve(root);
  if (fs.lstatSync(resolvedRoot).isSymbolicLink()) {
    throw new PathSafetyError('symlink', root, '');
  }
  const realRoot = canonicalizeRoot(resolvedRoot);
  const visit = (absolute: string): void => {
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) {
      throw new PathSafetyError('symlink', root, path.relative(realRoot, absolute));
    }
    if (!stat.isDirectory()) return;
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
      visit(path.join(absolute, entry.name));
    }
  };
  visit(realRoot);
}
