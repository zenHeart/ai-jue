import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PathSafetyError,
  isWithinRoot,
  resolvePathWithinRoot,
} from '../src/path-safety';
import { resolveSupportFilePath } from '../src/file-io';

const roots: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-path-safety-'));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('resolvePathWithinRoot', () => {
  it('resolves safe nested paths and rejects lexical escapes', () => {
    const root = tempDir();
    expect(resolvePathWithinRoot(root, 'nested/file.md')).toBe(
      path.join(fs.realpathSync(root), 'nested', 'file.md'),
    );
    for (const candidate of ['../outside', '/absolute/path', 'C:outside', '\\\\server\\share']) {
      expect(() => resolvePathWithinRoot(root, candidate)).toThrow(PathSafetyError);
    }
  });

  it('requires allowRoot for the root path itself', () => {
    const root = tempDir();
    expect(() => resolvePathWithinRoot(root, '.')).toThrow(PathSafetyError);
    expect(resolvePathWithinRoot(root, '.', { allowRoot: true })).toBe(fs.realpathSync(root));
  });

  it('rejects symlink escapes and dangling symlinks', () => {
    const root = tempDir();
    const outside = tempDir();
    fs.symlinkSync(outside, path.join(root, 'escape'), 'dir');
    fs.symlinkSync(path.join(root, 'missing'), path.join(root, 'dangling'), 'dir');

    expect(() => resolvePathWithinRoot(root, 'escape/file.md')).toThrow(PathSafetyError);
    expect(() => resolvePathWithinRoot(root, 'dangling/file.md')).toThrow(PathSafetyError);
  });

  it('allows symlinks that resolve inside the authorized root', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'real'));
    fs.symlinkSync(path.join(root, 'real'), path.join(root, 'alias'), 'dir');

    expect(resolvePathWithinRoot(root, 'alias/file.md')).toBe(
      path.join(fs.realpathSync(root), 'alias', 'file.md'),
    );
  });

  it('canonicalizes genuinely missing roots through their deepest existing ancestor', () => {
    const root = tempDir();
    const missingRoot = path.join(root, 'missing', 'nested');
    expect(resolvePathWithinRoot(missingRoot, 'file.md')).toBe(
      path.join(fs.realpathSync(root), 'missing', 'nested', 'file.md'),
    );
  });

  it('rejects dangling root and ancestor symlinks', () => {
    const root = tempDir();
    const danglingRoot = path.join(root, 'dangling-root');
    fs.symlinkSync(path.join(root, 'missing-target'), danglingRoot, 'dir');
    expect(() => resolvePathWithinRoot(danglingRoot, 'file.md')).toThrow(PathSafetyError);

    const ancestor = path.join(root, 'dangling-ancestor');
    fs.symlinkSync(path.join(root, 'missing-target'), ancestor, 'dir');
    expect(() => resolvePathWithinRoot(path.join(ancestor, 'child'), 'file.md')).toThrow(PathSafetyError);
  });

  it('rejects a symlink alias to the root when allowRoot is false', () => {
    const root = tempDir();
    fs.symlinkSync(root, path.join(root, 'self'), 'dir');
    expect(() => resolvePathWithinRoot(root, 'self')).toThrow(PathSafetyError);
    expect(resolvePathWithinRoot(root, 'self/file.md')).toBe(
      path.join(fs.realpathSync(root), 'self', 'file.md'),
    );
  });

  it('keeps Support File paths lexical under non-canonical or symlink roots', () => {
    const root = tempDir();
    const link = path.join(tempDir(), 'linked-root');
    fs.symlinkSync(root, link, 'dir');
    fs.mkdirSync(path.join(link, 'references'), { recursive: true });
    expect(resolveSupportFilePath(link, 'references/guide.md')).toBe(
      path.join(link, 'references', 'guide.md'),
    );
  });

  it('uses canonical root semantics for containment checks', () => {
    const root = tempDir();
    const inside = path.join(root, 'inside');
    const sibling = `${root}-sibling`;
    expect(isWithinRoot(root, inside)).toBe(true);
    expect(isWithinRoot(root, sibling)).toBe(false);
  });
});
