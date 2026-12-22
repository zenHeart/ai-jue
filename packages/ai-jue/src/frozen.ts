import fs from 'node:fs';
import { isProjectMarkdown, ASSET_DIR, CONFIG_FILE } from './paths';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { gitExecutable } from './git-executable';
import { isWithinRoot, resolvePathWithinRoot, stripManagedBlock } from 'ai-jue-core';
import { readPackageManifest } from './package-resolver';

function git(root: string, ...args: string[]): string {
  return execFileSync(gitExecutable(), ['--literal-pathspecs', ...args], {
    cwd: root, stdio: 'pipe', encoding: 'utf8', timeout: 15_000,
  });
}

/** Include ignored files too. Git's default status would silently miss untracked attachments. */
export function assertCommitted(root: string, ...inputs: string[]): void {
  const paths = inputs.map(input => path.relative(root, input));
  for (const relative of paths) resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
  try {
    git(root, 'ls-files', '--error-unmatch', '-z', '--', ...paths);
    if (git(root, 'ls-files', '-z', '--others', '--', ...paths)) throw new Error();
    git(root, 'diff', '--no-ext-diff', '--quiet', 'HEAD', '--', ...paths);
  } catch {
    throw new Error('Frozen input must match the checked-out Git commit: ' + paths.join(', '));
  }
}

/** npm ci verifies an archive as a unit. Other packages and project files need their own evidence. */
export function assertFrozenFile(root: string, file: string, archiveRoot?: string): void {
  if (archiveRoot && isWithinRoot(archiveRoot, file) &&
      !path.relative(archiveRoot, file).toLowerCase().split(path.sep).includes('node_modules')) {
    resolvePathWithinRoot(root, path.relative(root, file), { rejectSymlinks: true });
    return;
  }
  assertCommitted(root, file);
}

/** Compare only project inputs. Generated files beside them are valid outputs, never inputs. */
export function assertProjectInputs(root: string, generated: (dir: string) => boolean): void {
  const inputs = [CONFIG_FILE, ASSET_DIR, 'AGENTS.md'];
  const tracked = git(root, 'diff', '--relative', '--no-ext-diff', '--no-renames', '--name-only', '-z', 'HEAD', '--', ...inputs);
  const others = git(root, 'ls-files', '-z', '--others', '--', ...inputs);
  const checked = new Set<string>();
  for (const file of (tracked + others).split('\0').filter(Boolean)) {
    if (isProjectMarkdown(file) && generated(file)) continue;
    const skill = file.match(/^\.agents\/skills\/[^/]+(?=\/)/)?.[0];
    if (skill && (checked.has(skill) || generated(skill))) {
      checked.add(skill);
      continue;
    }
    if (file === 'AGENTS.md') {
      const current = resolvePathWithinRoot(root, file, { rejectSymlinks: true });
      const before = tracked.split('\0').includes(file) ? git(root, 'show', 'HEAD:./AGENTS.md') : '';
      if (fs.existsSync(current) && stripManagedBlock(fs.readFileSync(current, 'utf8')) === stripManagedBlock(before)) continue;
    }
    throw new Error('Frozen input must match the checked-out Git commit: ' + file);
  }
}

interface PackageEntry {
  version?: string;
  resolved?: string;
  link?: boolean;
  integrity?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

function dependency(pkg: PackageEntry, name: string) {
  return pkg.optionalDependencies?.[name] ?? pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
}

/** Check the actual Node resolution, including nested dependencies and npm file links.
 * npm ci verifies archive bytes. Local links must instead belong to the checked-out commit.
 */
export function lockedPackages(root: string) {
  // Reuse one verified lock snapshot across Adapters, presets and Capability references.
  // Each apply (including a watch rerun) starts fresh. File-only projects need no npm lock.
  let packages: Record<string, PackageEntry> | undefined;
  const key = (file: string) => path.relative(root, file).split(path.sep).join('/');
  return (owner: string, name: string, dir: string): string | undefined => {
    if (!packages) {
      const lock = path.join(root, 'package-lock.json');
      assertCommitted(root, lock, path.join(root, 'package.json'));
      packages = readPackageManifest(lock).packages as Record<string, PackageEntry> | undefined;
    }
    const pkg = readPackageManifest(path.join(dir, 'package.json'));
    const spec = dependency(readPackageManifest(path.join(owner, 'package.json')), name);
    const entry = packages?.[key(dir)];
    const declaring = packages?.[key(owner)];
    if (!spec || !declaring || dependency(declaring, name) !== spec || !entry ||
        pkg.name !== name || !pkg.version || entry.version !== pkg.version)
      throw new Error('Frozen npm dependency mismatch for ' + name + '. Check package-lock.json and run npm ci.');
    if (/(^|\/)node_modules\//.test(key(dir))) {
      if (!/^sha(256|384|512)-[A-Za-z0-9+/]+=*$/.test(entry.integrity ?? ''))
        throw new Error('Missing npm integrity for ' + name);
      return dir;
    }
    const link = packages?.['node_modules/' + name];
    if (!link?.link || link.resolved !== key(dir)) throw new Error('Unverified npm link for ' + name);
    assertCommitted(root, dir);
  };
}
