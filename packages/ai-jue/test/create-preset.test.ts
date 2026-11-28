import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    success: vi.fn(),
  },
}));

import { handler, isValidPresetName } from '../src/commands/create-preset';
import { logger } from '../src/logger';

const originalCwd = process.cwd();
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-create-preset-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = 0;
  vi.clearAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('create-preset', () => {
  it('scaffolds the canonical preset package contract without a runtime entrypoint', async () => {
    const tempDir = makeTempDir();
    process.chdir(tempDir);

    await handler({ name: 'example', _: [], $0: 'jue' } as any);

    const presetDir = path.join(tempDir, 'jue-preset-example');
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(presetDir, 'package.json'), 'utf8'),
    );

    expect(packageJson.main).toBeUndefined();
    expect(packageJson.ai).toEqual({ presets: [] });
    expect(packageJson.files).toEqual(
      expect.arrayContaining([
        'AGENTS.md',
        'commands',
        'rules',
        'skills',
        'agents',
        'hooks',
        'mcp.json',
        'tools',
      ]),
    );
    expect(
      fs.readFileSync(
        path.join(presetDir, 'commands', 'example', 'prompt.md'),
        'utf8',
      ),
    ).toContain('Run the example command workflow.');
    expect(logger.warn).toHaveBeenCalled();
  });

  it('validates safe preset identifiers', () => {
    for (const valid of ['example', 'my-team', 'team_2', 'React19', 'a']) {
      expect(isValidPresetName(valid), valid).toBe(true);
    }
    for (const invalid of [
      '',
      '   ',
      '../escape',
      '..',
      '.',
      'a/b',
      'a\\b',
      'foo..bar',
      '-leading-dash',
      '_leading_underscore',
      'has space',
      '@scope/pkg',
    ]) {
      expect(isValidPresetName(invalid), invalid).toBe(false);
    }
  });

  it.each([
    '../escape',
    'nested/dir',
    'win\\sep',
    'a..b',
    '-leading',
    '',
    'with space',
  ])('rejects unsafe preset name %j without creating directories', async (unsafeName) => {
    const parentDir = makeTempDir();
    const workDir = path.join(parentDir, 'workspace');
    fs.mkdirSync(workDir, { recursive: true });
    process.chdir(workDir);

    await handler({ name: unsafeName, _: [], $0: 'jue' } as any);

    expect(process.exitCode).toBe(1);
    expect(logger.error).toHaveBeenCalled();
    expect(fs.readdirSync(workDir)).toEqual([]);
    expect(fs.readdirSync(parentDir)).toEqual(['workspace']);
  });
});
