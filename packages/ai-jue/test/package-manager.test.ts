import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertSafePackageName,
  buildDevDependencyInstallArgs,
  detectPackageManager,
  packageManagerExecutable,
  packageManagerSpawnOptions,
} from '../src/package-manager';

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-package-manager-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('package manager', () => {
  it('detects pnpm before yarn and defaults to npm', () => {
    const root = tempDir();
    expect(detectPackageManager(root)).toBe('npm');
    fs.writeFileSync(path.join(root, 'yarn.lock'), '');
    expect(detectPackageManager(root)).toBe('yarn');
    fs.writeFileSync(path.join(root, 'pnpm-lock.yaml'), '');
    expect(detectPackageManager(root)).toBe('pnpm');
  });

  it('builds the existing npm/pnpm/yarn dev-dependency commands', () => {
    expect(buildDevDependencyInstallArgs('npm', 'jue-preset-demo')).toEqual([
      'install', '-D', 'jue-preset-demo',
    ]);
    expect(buildDevDependencyInstallArgs('pnpm', 'jue-preset-demo')).toEqual([
      'add', '-D', 'jue-preset-demo',
    ]);
    expect(buildDevDependencyInstallArgs('yarn', 'jue-preset-demo')).toEqual([
      'add', '-D', 'jue-preset-demo',
    ]);
  });

  it('adds --ignore-scripts only when requested', () => {
    expect(buildDevDependencyInstallArgs('npm', 'ai-jue-adapter-claude', { ignoreScripts: true })).toEqual([
      'install', '-D', '--ignore-scripts', 'ai-jue-adapter-claude',
    ]);
    expect(buildDevDependencyInstallArgs('pnpm', 'ai-jue-adapter-claude', { ignoreScripts: true })).toEqual([
      'add', '-D', '--ignore-scripts', 'ai-jue-adapter-claude',
    ]);
  });

  it('maps package managers to the platform executable', () => {
    for (const packageManager of ['npm', 'pnpm', 'yarn'] as const) {
      expect(packageManagerExecutable(packageManager, 'linux')).toBe(packageManager);
      expect(packageManagerExecutable(packageManager, 'win32')).toBe(`${packageManager}.cmd`);
    }
  });

  it('enables shell only for Windows spawns', () => {
    expect(packageManagerSpawnOptions('/project', { SAFE: '1' }, 'linux')).toEqual({
      cwd: '/project',
      stdio: 'inherit',
      env: { SAFE: '1' },
    });
    expect(packageManagerSpawnOptions('/project', { SAFE: '1' }, 'win32')).toEqual({
      cwd: '/project',
      stdio: 'inherit',
      env: { SAFE: '1' },
      shell: true,
    });
  });

  it('accepts safe package names and rejects shell metacharacters', () => {
    expect(() => assertSafePackageName('jue-preset-demo')).not.toThrow();
    expect(() => assertSafePackageName('@scope/jue-preset-demo')).not.toThrow();
    for (const unsafe of ['foo&calc', 'foo;calc', 'foo|calc', 'foo\ncalc', '../escape', 'foo bar']) {
      expect(() => assertSafePackageName(unsafe)).toThrow(/Unsafe package name/);
      expect(() => buildDevDependencyInstallArgs('npm', unsafe)).toThrow(/Unsafe package name/);
    }
  });
});
