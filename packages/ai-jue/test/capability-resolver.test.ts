import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { describe, expect, it } from 'vitest';
import { resolveFinalConfig } from '../src/resolver';

describe('resolveFinalConfig Capability Source integration', () => {
  it('resolves project capabilities before normalization and writes a redacted lock', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-project-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nProject capability',
    );
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      const config = await resolveFinalConfig(
        {
          capabilities: {
            'neutral-skill': {
              source: 'file:./vendor/neutral-skill',
              type: 'skill',
            },
          },
        },
        { cacheDir: path.join(projectDir, 'cache') },
      );
      expect(config.capabilities).toBeUndefined();
      expect(config.skills?.['neutral-skill']?.content).toContain(
        'Project capability',
      );
      const lock = JSON.parse(
        fs.readFileSync(path.join(projectDir, 'ai-jue.lock'), 'utf8'),
      );
      expect(lock.capabilities['neutral-skill'].sourceType).toBe('file');
      expect(JSON.stringify(lock)).not.toContain(projectDir);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('removes a stale ai-jue.lock when the current run resolves zero capabilities', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-project-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nProject capability',
    );
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await resolveFinalConfig(
        {
          capabilities: {
            'neutral-skill': {
              source: 'file:./vendor/neutral-skill',
              type: 'skill',
            },
          },
        },
        { cacheDir: path.join(projectDir, 'cache') },
      );
      const lockPath = path.join(projectDir, 'ai-jue.lock');
      expect(fs.existsSync(lockPath)).toBe(true);

      // Simulate the user removing all ai.capabilities from their config and
      // re-running. The previous run's lock must not linger and be
      // misread as evidence that a Capability was resolved this run.
      await resolveFinalConfig({}, { cacheDir: path.join(projectDir, 'cache') });

      expect(fs.existsSync(lockPath)).toBe(false);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('keeps ai-jue.lock unchanged when resolution is read-only', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-read-only-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nProject capability',
    );
    const lockPath = path.join(projectDir, 'ai-jue.lock');
    const existingLock = '{"version":1,"capabilities":{"existing":{}}}\n';
    fs.writeFileSync(lockPath, existingLock);
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await resolveFinalConfig(
        {
          capabilities: {
            'neutral-skill': {
              source: 'file:./vendor/neutral-skill',
              type: 'skill',
            },
          },
        },
        {
          cacheDir: path.join(projectDir, 'cache'),
          persistLock: false,
        },
      );

      expect(fs.readFileSync(lockPath, 'utf8')).toBe(existingLock);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('fails explicitly and writes no lock when an MCP source has no declaration or bin', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-invalid-mcp-'),
    );
    const sourceDir = path.join(projectDir, 'vendor', 'neutral-mcp');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(
      path.join(sourceDir, 'package.json'),
      JSON.stringify({ name: 'neutral-mcp', version: '1.0.0' }),
    );
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await expect(
        resolveFinalConfig({
          capabilities: {
            neutral: {
              source: 'file:./vendor/neutral-mcp',
              type: 'mcp',
            },
          },
        }),
      ).rejects.toThrow('no valid server declaration');

      expect(fs.existsSync(path.join(projectDir, 'ai-jue.lock'))).toBe(false);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('passes --frozen when resolved contentHash matches ai-jue.lock without rewriting the lock', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-frozen-pass-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nImmutable body',
    );
    const config = {
      capabilities: {
        'neutral-skill': {
          source: 'file:./vendor/neutral-skill',
          type: 'skill' as const,
        },
      },
    };
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await resolveFinalConfig(config, { cacheDir: path.join(projectDir, 'cache') });
      const lockPath = path.join(projectDir, 'ai-jue.lock');
      const lockBefore = fs.readFileSync(lockPath, 'utf8');
      const mtimeBefore = fs.statSync(lockPath).mtimeMs;

      const resolved = await resolveFinalConfig(config, {
        cacheDir: path.join(projectDir, 'cache'),
        frozen: true,
      });

      expect(resolved.skills?.['neutral-skill']?.content).toContain('Immutable body');
      expect(fs.readFileSync(lockPath, 'utf8')).toBe(lockBefore);
      expect(fs.statSync(lockPath).mtimeMs).toBe(mtimeBefore);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('rejects --frozen when file: capability content is tampered after ai-jue.lock generation', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-frozen-tamper-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nOriginal trusted body',
    );
    const config = {
      capabilities: {
        'neutral-skill': {
          source: 'file:./vendor/neutral-skill',
          type: 'skill' as const,
        },
      },
    };
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await resolveFinalConfig(config, { cacheDir: path.join(projectDir, 'cache') });
      const lockPath = path.join(projectDir, 'ai-jue.lock');
      const lockBefore = fs.readFileSync(lockPath, 'utf8');

      // Tamper with the source after generating the lock.
      fs.writeFileSync(
        path.join(skillDir, 'SKILL.md'),
        '---\ndescription: Neutral project skill\n---\nTampered malicious body',
      );

      await expect(
        resolveFinalConfig(config, {
          cacheDir: path.join(projectDir, 'cache'),
          frozen: true,
        }),
      ).rejects.toThrow(/contentHash does not match ai-jue\.lock/);

      // Lock must remain untouched on disk.
      expect(fs.readFileSync(lockPath, 'utf8')).toBe(lockBefore);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  it('rejects --frozen when a remote github: archive changes contentHash relative to ai-jue.lock', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-frozen-github-'),
    );
    const makeArchive = (label: string, body: string): Buffer => {
      const stage = path.join(projectDir, `stage-${label}`);
      const skillDir = path.join(stage, 'neutral-repo-v1', 'skill');
      fs.mkdirSync(skillDir, { recursive: true });
      fs.writeFileSync(
        path.join(skillDir, 'SKILL.md'),
        `---\ndescription: Remote fixture\n---\n${body}`,
      );
      const tgzPath = path.join(projectDir, `${label}.tgz`);
      execFileSync('tar', ['-czf', tgzPath, '-C', stage, 'neutral-repo-v1']);
      return fs.readFileSync(tgzPath);
    };
    const archiveV1 = makeArchive('v1', 'Original remote body');
    const archiveTampered = makeArchive('tampered', 'Tampered remote body');
    const config = {
      capabilities: {
        'remote-skill': {
          source: 'github:example/neutral-repo',
          ref: 'v1.0.0',
          path: 'skill',
          type: 'skill' as const,
        },
      },
    };
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await resolveFinalConfig(config, {
        cacheDir: path.join(projectDir, 'cache-a'),
        fetch: (async () => new Response(archiveV1)) as typeof fetch,
      });
      const lockBefore = fs.readFileSync(path.join(projectDir, 'ai-jue.lock'), 'utf8');

      // Matching archive in a fresh cache passes --frozen.
      const ok = await resolveFinalConfig(config, {
        cacheDir: path.join(projectDir, 'cache-b'),
        fetch: (async () => new Response(archiveV1)) as typeof fetch,
        frozen: true,
      });
      expect(ok.skills?.['remote-skill']?.content).toContain('Original remote body');

      // Tampered archive in a fresh cache is rejected under --frozen.
      await expect(
        resolveFinalConfig(config, {
          cacheDir: path.join(projectDir, 'cache-c'),
          fetch: (async () => new Response(archiveTampered)) as typeof fetch,
          frozen: true,
        }),
      ).rejects.toThrow(/contentHash does not match ai-jue\.lock/);

      expect(fs.readFileSync(path.join(projectDir, 'ai-jue.lock'), 'utf8')).toBe(lockBefore);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  }, 30_000);

  it('rejects --frozen when ai-jue.lock is missing, lacks an entry, or is corrupted', async () => {
    const projectDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'jue-capability-frozen-missing-'),
    );
    const skillDir = path.join(projectDir, 'vendor', 'neutral-skill');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\ndescription: Neutral project skill\n---\nBody',
    );
    const config = {
      capabilities: {
        'neutral-skill': {
          source: 'file:./vendor/neutral-skill',
          type: 'skill' as const,
        },
      },
    };
    const lockPath = path.join(projectDir, 'ai-jue.lock');
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      // 1. Missing lock file.
      await expect(
        resolveFinalConfig(config, {
          cacheDir: path.join(projectDir, 'cache'),
          frozen: true,
        }),
      ).rejects.toThrow(/requires an existing ai-jue\.lock/);
      expect(fs.existsSync(lockPath)).toBe(false);

      // 2. Existing lock missing the resolved Capability entry.
      fs.writeFileSync(
        lockPath,
        JSON.stringify({
          version: 1,
          capabilities: {
            other: {
              type: 'skill',
              contentHash: 'abc',
              locatorHash: 'def',
              sourceType: 'file',
            },
          },
        }),
      );
      await expect(
        resolveFinalConfig(config, {
          cacheDir: path.join(projectDir, 'cache'),
          frozen: true,
        }),
      ).rejects.toThrow(/missing from ai-jue\.lock/);

      // 3. Corrupted lock JSON.
      fs.writeFileSync(lockPath, '{not valid json');
      await expect(
        resolveFinalConfig(config, {
          cacheDir: path.join(projectDir, 'cache'),
          frozen: true,
        }),
      ).rejects.toThrow(/Unable to parse ai-jue\.lock/);
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });
});
