import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  canResolvePackageManifest,
  findOwningPackageJson,
  readPackageManifest,
  resolvePackageEntry,
  resolvePackageManifest,
} from '../src/package-resolver';

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-package-resolver-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('package resolver', () => {
  it('resolves and reads a package manifest from the requested search path', () => {
    const root = tempDir();
    const packageDir = path.join(root, 'node_modules', 'jue-preset-demo');
    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({ name: 'jue-preset-demo', version: '1.2.3' }),
    );

    const resolved = resolvePackageManifest('jue-preset-demo', [root]);

    expect(fs.realpathSync(resolved.packageDir)).toBe(fs.realpathSync(packageDir));
    expect(resolved.manifest).toEqual({ name: 'jue-preset-demo', version: '1.2.3' });
  });

  it('preserves caller-provided resolution order', () => {
    const first = tempDir();
    const second = tempDir();
    for (const [root, version] of [[first, '1.0.0'], [second, '2.0.0']] as const) {
      const packageDir = path.join(root, 'node_modules', 'jue-preset-ordered');
      fs.mkdirSync(packageDir, { recursive: true });
      fs.writeFileSync(
        path.join(packageDir, 'package.json'),
        JSON.stringify({ name: 'jue-preset-ordered', version }),
      );
    }

    expect(resolvePackageManifest('jue-preset-ordered', [first, second]).manifest.version).toBe('1.0.0');
    expect(resolvePackageManifest('jue-preset-ordered', [second, first]).manifest.version).toBe('2.0.0');
  });

  it('resolves a public entry when exports hide package.json', () => {
    const root = tempDir();
    const packageDir = path.join(root, 'node_modules', 'jue-extension-exported');
    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({
        name: 'jue-extension-exported',
        version: '1.0.0',
        exports: { '.': { require: './dist/index.js', default: './dist/index.js' } },
      }),
    );
    fs.mkdirSync(path.join(packageDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(packageDir, 'dist/index.js'), 'module.exports = {};\n');

    const resolved = resolvePackageEntry('jue-extension-exported', [root]);

    expect(fs.realpathSync(resolved.entryPath)).toBe(
      fs.realpathSync(path.join(packageDir, 'dist/index.js')),
    );
    expect(fs.realpathSync(resolved.packageJsonPath)).toBe(
      fs.realpathSync(path.join(packageDir, 'package.json')),
    );
    expect(resolved.manifest.name).toBe('jue-extension-exported');
  });

  it('finds the owning manifest from a nested entry file', () => {
    const root = tempDir();
    const packageDir = path.join(root, 'node_modules', 'jue-extension-nested');
    const entryPath = path.join(packageDir, 'dist/deep/index.js');
    fs.mkdirSync(path.dirname(entryPath), { recursive: true });
    fs.writeFileSync(path.join(packageDir, 'package.json'), JSON.stringify({ name: 'jue-extension-nested' }));
    fs.writeFileSync(entryPath, 'module.exports = {};\n');

    expect(fs.realpathSync(findOwningPackageJson(entryPath))).toBe(
      fs.realpathSync(path.join(packageDir, 'package.json')),
    );
  });

  it('rejects unreadable or non-object manifests without losing error metadata', () => {
    const root = tempDir();
    const invalidJson = path.join(root, 'invalid.json');
    const nonObject = path.join(root, 'array.json');
    const missing = path.join(root, 'missing.json');
    fs.writeFileSync(invalidJson, '{');
    fs.writeFileSync(nonObject, '[]');

    expect(() => readPackageManifest(invalidJson)).toThrow(SyntaxError);
    expect(() => readPackageManifest(invalidJson)).toThrow(/Invalid package manifest/);
    expect(() => readPackageManifest(nonObject)).toThrow(/expected an object/);
    try {
      readPackageManifest(missing);
      throw new Error('expected missing manifest to throw');
    } catch (error: any) {
      expect(error.code).toBe('ENOENT');
      expect(error.path).toBe(missing);
      expect(error.message).toContain(missing);
    }
  });

  it('reports missing packages without throwing from the boolean probe', () => {
    expect(canResolvePackageManifest('jue-preset-does-not-exist', [tempDir()])).toBe(false);
  });
});
