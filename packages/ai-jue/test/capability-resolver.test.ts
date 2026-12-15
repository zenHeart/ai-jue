import { createHash } from 'node:crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { describe, expect, it } from 'vitest';
import { resolveFinalConfig } from '../src/resolver';

describe('resolveFinalConfig Capability Source integration', () => {
  it.each(['modified', 'removed', 'added', 'staged'])('guards %s files against HEAD without private locks', async drift => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-frozen-'));
    const git = (...args: string[]) => execFileSync('git', ['-c', 'core.hooksPath=' + os.devNull, ...args], { cwd: root });
    const file = path.join(root, 'bundle', 'SKILL.md');
    const old = path.join(root, 'ai-jue.lock');
    const config = { capabilities: { neutral: { source: 'file:./bundle', type: 'skill' } } };
    const options = { configRoot: root, frozen: true };
    try {
      fs.mkdirSync(path.dirname(file));
      fs.writeFileSync(file, '---\ndescription: Example\n---\nTrusted');
      fs.writeFileSync(old, 'untouched');
      git('init', '-q');
      git('add', 'bundle');
      git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'initial');
      const result = await resolveFinalConfig(config, options);
      expect(result.skills?.neutral?.prompt).toContain('Trusted');
      await resolveFinalConfig({}, { configRoot: root });
      expect(fs.readFileSync(old, 'utf8')).toBe('untouched');
      if (drift === 'added') fs.writeFileSync(file + '.extra', 'unknown');
      else if (drift === 'removed') fs.unlinkSync(file);
      else fs.appendFileSync(file, 'changed');
      if (drift === 'staged') git('add', 'bundle');
      await expect(resolveFinalConfig(config, options)).rejects.toThrow(/Git commit/);
    } finally {
      fs.rmSync(root, { force: true, recursive: true });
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

  it('rejects --frozen when a remote github: archive fails its configured integrity check', async () => {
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
          ref: 'a'.repeat(40),
          integrity: 'sha256-' + createHash('sha256').update(archiveV1).digest('base64'),
          path: 'skill',
          type: 'skill' as const,
        },
      },
    };
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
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
      ).rejects.toThrow(/integrity verification/);

    } finally {
      process.chdir(originalCwd);
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  }, 30_000);
});
