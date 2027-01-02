import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { execFileSync } from 'child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CapabilityRegistry } from 'ai-jue-core';
import { loadCapabilityRefs, capabilityCacheDestination } from '../src/capability-source';

function sri(bytes: Buffer, algorithm: 'sha256' | 'sha384' | 'sha512' = 'sha256'): string {
  return `${algorithm}-${crypto.createHash(algorithm).update(bytes).digest('base64')}`;
}

interface RawTarEntry {
  name: string;
  content?: Buffer;
  typeflag?: string;
  devmajor?: number;
  devminor?: number;
}

/**
 * Builds a minimal POSIX ustar `.tgz` archive in memory so security tests can
 * craft backslash paths and device/FIFO nodes without root privileges.
 */
function createRawTgz(entries: RawTarEntry[]): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    const data = entry.content ?? Buffer.alloc(0);
    const header = Buffer.alloc(512, 0);
    header.write(entry.name, 0, 100, 'utf8');
    header.write('0000644\0', 100, 8, 'ascii');
    header.write('0000000\0', 108, 8, 'ascii');
    header.write('0000000\0', 116, 8, 'ascii');
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii');
    header.write('00000000000\0', 136, 12, 'ascii');
    header.fill(0x20, 148, 156);
    header.write(entry.typeflag ?? '0', 156, 1, 'ascii');
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');
    if (entry.devmajor !== undefined) {
      header.write(`${entry.devmajor.toString(8).padStart(7, '0')}\0`, 329, 8, 'ascii');
    }
    if (entry.devminor !== undefined) {
      header.write(`${entry.devminor.toString(8).padStart(7, '0')}\0`, 337, 8, 'ascii');
    }
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    blocks.push(header);
    if (data.length > 0) {
      blocks.push(data);
      const remainder = data.length % 512;
      if (remainder !== 0) {
        blocks.push(Buffer.alloc(512 - remainder, 0));
      }
    }
  }
  blocks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(blocks));
}

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-capability-source-'));
  tempDirs.push(dir);
  return dir;
}

function writeSkill(root: string, body = 'Use the neutral workflow.'): Buffer {
  fs.mkdirSync(path.join(root, 'references', 'nested'), { recursive: true });
  fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'SKILL.md'),
    '---\nname: neutral-skill\ndescription: Neutral fixture\n---\n' + body,
  );
  fs.writeFileSync(
    path.join(root, 'references', 'nested', '说明.md'),
    'Neutral reference',
  );
  fs.writeFileSync(path.join(root, 'search.md'), 'Root sidecar');
  fs.mkdirSync(path.join(root, 'guides'), { recursive: true });
  fs.writeFileSync(path.join(root, 'guides', 'usage.md'), 'Nested root sidecar');
  const binary = Buffer.from([0, 255, 128, 10]);
  fs.writeFileSync(path.join(root, 'assets', 'sample.bin'), binary);
  return binary;
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Capability Source', () => {
  it.each([undefined, new CapabilityRegistry()])(
    'rejects an unregistered namespaced type before resolving any selected source (registry=%s)',
    async (registry) => {
      const root = tempDir();
      const cacheDir = path.join(root, 'cache');
      const mockFetch = vi.fn(async () => { throw new Error('unexpected source fetch'); });
      const refs = {
        a: { source: 'github:example/neutral-repo', ref: 'a'.repeat(40), type: 'skill' },
        z: { source: 'github:example/neutral-repo', ref: 'a'.repeat(40), type: 'team/badge' },
      };
      await expect(loadCapabilityRefs(refs, root, { cacheDir, fetch: mockFetch, registry }))
        .rejects.toThrow(/trusted Extension/);
      expect(mockFetch).not.toHaveBeenCalled();
      expect(fs.existsSync(cacheDir)).toBe(false);
    },
  );

  it('loads a file: Agent Skill with nested UTF-8 and binary resources', async () => {
    const root = tempDir();
    const skillDir = path.join(root, 'capabilities', 'neutral-skill');
    const binary = writeSkill(skillDir);
    fs.writeFileSync(path.join(skillDir, 'package.json'), '{"name":"source"}');
    fs.writeFileSync(path.join(skillDir, 'source.tgz'), 'Source archive');
    fs.writeFileSync(path.join(skillDir, 'SKILL.fr.md'), 'Pièce jointe');

    const result = await loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'file:./capabilities/neutral-skill',
          path: './',
          type: 'skill',
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    expect(result.config.skills?.['neutral-skill']?.content).toContain(
      'neutral workflow',
    );
    expect(
      result.config.skills?.['neutral-skill']?.references?.['nested/说明.md'],
    ).toBe('Neutral reference');
    expect(
      result.config.skills?.['neutral-skill']?.assets?.['sample.bin'],
    ).toEqual({
      content: binary.toString('base64'),
      encoding: 'base64',
    });
    expect(result.config.skills?.['neutral-skill']?.files).toEqual({
      'SKILL.fr.md': 'Pièce jointe',
      'guides/usage.md': 'Nested root sidecar',
      'search.md': 'Root sidecar',
    });
    expect(JSON.stringify(result)).not.toContain(root);
  });

  it('rejects nested symlinks that escape the selected Capability source', async () => {
    const root = tempDir();
    const skillDir = path.join(root, 'capabilities', 'neutral-skill');
    writeSkill(skillDir);
    const outside = path.join(root, 'outside.md');
    fs.writeFileSync(outside, 'Outside content');
    fs.unlinkSync(path.join(skillDir, 'SKILL.md'));
    fs.symlinkSync(outside, path.join(skillDir, 'SKILL.md'));

    await expect(loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'file:./capabilities/neutral-skill',
          type: 'skill',
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    )).rejects.toThrow(/symlink/);
  });

  it('rejects symlinks in the ref.path selection chain', async () => {
    const root = tempDir();
    const sourceDir = path.join(root, 'source');
    const realSkill = path.join(sourceDir, 'real-skill');
    writeSkill(realSkill);
    fs.symlinkSync(realSkill, path.join(sourceDir, 'alias-skill'), 'dir');

    await expect(loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'file:./source',
          path: 'alias-skill',
          type: 'skill',
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    )).rejects.toThrow(/symlink/);
  });

  it('rejects a symlink source root even when ref.path is also selected', async () => {
    const root = tempDir();
    const sourceDir = path.join(root, 'source');
    writeSkill(path.join(sourceDir, 'demo'));
    fs.symlinkSync(sourceDir, path.join(root, 'source-link'), 'dir');

    await expect(loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'file:./source-link',
          path: 'demo',
          type: 'skill',
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    )).rejects.toThrow(/symlink/);
  });

  it('keeps source paths out of the resolved configuration', async () => {
    const root = tempDir();
    const skillDir = path.join(root, 'capabilities', 'neutral-skill');
    writeSkill(skillDir);

    const result = await loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'file:./capabilities/neutral-skill',
          type: 'skill',
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    // Must still not leak the resolved absolute filesystem path.
    expect(JSON.stringify(result)).not.toContain(root);
  });

  it('loads npm: from a local tarball without executing package code', async () => {
    const root = tempDir();
    const packageDir = path.join(root, 'package');
    fs.mkdirSync(packageDir);
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({
        name: 'neutral-mcp-fixture',
        version: '1.0.0',
        bin: { neutral: 'server.js' },
        scripts: { postinstall: 'node should-not-run.js' },
      }),
    );
    fs.writeFileSync(path.join(packageDir, 'server.js'), '');
    const packDir = path.join(root, 'packs');
    fs.mkdirSync(packDir);
    const archiveName = 'neutral-mcp-fixture-1.0.0.tgz';
    execFileSync('tar', [
      '-czf',
      path.join(packDir, archiveName),
      '-C',
      root,
      'package',
    ]);

    const result = await loadCapabilityRefs(
      {
        neutral: {
          source: `npm:file:${path.join(packDir, archiveName)}`,
          type: 'mcp',
          config: { scope: 'project' },
        },
      },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    expect(result.config.mcp?.servers?.neutral).toEqual({
      command: 'npx',
      args: ['-y', 'neutral-mcp-fixture'],
      scope: 'project',
    });
  }, 30_000);

  it('resolves github: with an integrity-checked archive on two cold starts', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-main', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-main',
    ]);
    const archive = fs.readFileSync(archivePath);
    const mockFetch = async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      });
    const refs = {
      'neutral-skill': {
        source: 'github:example/neutral-repo',
        ref: 'a'.repeat(40),
        integrity: sri(archive),
        path: 'skill',
        type: 'skill',
      },
    } as const;

    const first = await loadCapabilityRefs(refs, root, {
      cacheDir: path.join(root, 'cache-a'),
      fetch: mockFetch as typeof fetch,
      frozen: true,
    });
    const second = await loadCapabilityRefs(refs, root, {
      cacheDir: path.join(root, 'cache-b'),
      fetch: mockFetch as typeof fetch,
      frozen: true,
    });

    expect(first.config).toEqual(second.config);
    expect(first.config.skills?.['neutral-skill']).toBeDefined();
    const cacheDir = path.join(root, 'cache-a');
    const dest = capabilityCacheDestination(refs['neutral-skill'], cacheDir);
    const extracted = path.join(dest, 'unpacked/neutral-repo-main/skill');
    for (const name of ['extra.md', 'SKILL.md']) {
      const file = path.join(extracted, name);
      fs.writeFileSync(file, 'local drift');
      await expect(loadCapabilityRefs(refs, root, { cacheDir, frozen: true, readOnly: true }))
        .rejects.toThrow(/unpacked/);
      fs.unlinkSync(file);
    }
  }, 30_000);

  it.each([
    [
      'pending status',
      { source: 'file:./skill', type: 'skill', status: 'pending' },
      'not loadable',
    ],
    [
      'unknown type',
      { source: 'file:./skill', type: 'unknown' },
      'unknown type',
    ],
    [
      'unsafe selected path',
      {
        source: 'file:./skill',
        type: 'skill',
        path: '../outside',
      },
      'must stay inside',
    ],
  ])('rejects %s', async (_label, ref, message) => {
    const root = tempDir();
    writeSkill(path.join(root, 'skill'));
    await expect(
      loadCapabilityRefs({ neutral: ref }, root, {
        cacheDir: path.join(root, 'cache'),
      }),
    ).rejects.toThrow(message);
  });

  it('warns and continues on floating github refs outside frozen mode', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-main', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-main',
    ]);
    const archive = fs.readFileSync(archivePath);
    const mockFetch = async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const result = await loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            path: 'skill',
            type: 'skill',
          },
        },
        root,
        { cacheDir: path.join(root, 'cache'), fetch: mockFetch as typeof fetch },
      );

      expect(result.config.skills?.['neutral-skill']).toBeDefined();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('pinned ref'));
      expect(JSON.stringify(warnSpy.mock.calls)).not.toContain('neutral-repo');
    } finally {
      warnSpy.mockRestore();
    }
  }, 30_000);

  it('reuses the local cache for github: sources instead of re-fetching', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-v1', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-v1',
    ]);
    const archive = fs.readFileSync(archivePath);
    const fetchSpy = vi.fn(async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      }),
    );
    const ref = {
      source: 'github:example/neutral-repo',
      ref: 'v1.0.0',
      path: 'skill',
      type: 'skill' as const,
    };
    const cacheDir = path.join(root, 'cache');

    await loadCapabilityRefs({ 'neutral-skill': ref }, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
    });
    const second = await loadCapabilityRefs({ 'neutral-skill': ref }, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
      readOnly: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(second.config.skills?.['neutral-skill']?.content).toContain(
      'neutral workflow',
    );
  }, 30_000);

  it.each(['github:example/team', 'npm:jue-preset-team@1.0.0'])(
    'reuses a mirrored %s archive in frozen read-only checks',
    async source => {
      const root = tempDir();
      const mirrorDir = path.join(root, 'mirror');
      const cacheDir = path.join(root, 'cache');
      const handbook = { type: 'http', url: 'https://handbook.example.invalid/mcp' };
      const mcp = { servers: { handbook } };
      const archive = createRawTgz([
        { name: 'team/mcp.json', content: Buffer.from(JSON.stringify(mcp)) },
      ]);
      const ref = {
        type: 'mcp', source, integrity: sri(archive),
        ...(source.startsWith('github:') ? { ref: 'a'.repeat(40) } : {}),
      };
      const key = path.basename(capabilityCacheDestination(ref, cacheDir));
      fs.mkdirSync(mirrorDir);
      const file = path.join(mirrorDir, key + '.tgz');
      fs.writeFileSync(file, archive);
      const options = { cacheDir, frozen: true, fetch: vi.fn() };
      const resolve = (extra: { mirrorDir?: string; readOnly?: boolean }) =>
        loadCapabilityRefs({ handbook: ref }, root, { ...options, ...extra });
      expect((await resolve({ mirrorDir })).config.mcp).toEqual(mcp);
      fs.writeFileSync(file, 'changed');
      await expect(resolve({ mirrorDir })).rejects.toThrow(/integrity/i);
      expect((await resolve({ readOnly: true })).config.mcp).toEqual(mcp);
      expect(options.fetch).not.toHaveBeenCalled();
    },
  );

  it('reports an anonymous GitHub lookup failure without disclosing the source or response', async () => {
    const root = tempDir();
    const ref = { type: 'mcp', source: 'github:example/team', ref: 'v1' };
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response('response marker', { status: 404 }));
    const result = loadCapabilityRefs({ handbook: ref }, root, {
      cacheDir: path.join(root, 'cache'), fetch: fetch as typeof globalThis.fetch, githubToken: null,
    });
    await expect(result).rejects.toThrow(/404.*public.*ref.*npm:.*file:/i);
    await expect(result).rejects.not.toThrow(/example|response marker/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', redirect: 'error' });
    expect(fetch.mock.calls[0][1]?.headers).toBeUndefined();
  });

  it('uses a runtime GitHub token for private archives without exposing it in errors', async () => {
    const root = tempDir();
    const fixtureValue = ['fixture', 'value'].join('-');
    const archive = createRawTgz([
      { name: 'private-repo-v1/skill/SKILL.md', content: Buffer.from('---\nname: private\ndescription: Private\n---\n') },
    ]);
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe('https://api.github.com/repos/example/secure-repo/tarball/v1');
      expect(init?.headers).toMatchObject({
        Authorization: `Bearer ${fixtureValue}`,
        Accept: 'application/vnd.github+json',
      });
      return new Response(archive, { status: 200 });
    });
    await loadCapabilityRefs(
      { secured: { type: 'skill', source: 'github:example/secure-repo', ref: 'v1', path: 'skill' } },
      root,
      { cacheDir: path.join(root, 'cache'), fetch: fetch as typeof globalThis.fetch, githubToken: fixtureValue },
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('prefers GITHUB_TOKEN over GH_TOKEN for runtime authorization', async () => {
    const root = tempDir();
    vi.stubEnv('GITHUB_TOKEN', ['github', 'fixture'].join('-'));
    vi.stubEnv('GH_TOKEN', ['fallback', 'fixture'].join('-'));
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ Authorization: 'Bearer github-fixture' });
      return new Response(createRawTgz([
        { name: 'repo-v1/SKILL.md', content: Buffer.from('---\nname: private\ndescription: Private\n---\n') },
      ]), { status: 200 });
    });
    await loadCapabilityRefs(
      { secured: { type: 'skill', source: 'github:example/secure-repo', ref: 'v1' } },
      root,
      { cacheDir: path.join(root, 'cache'), fetch: fetch as typeof globalThis.fetch },
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports rejected GitHub authorization without exposing the token or repository', async () => {
    const root = tempDir();
    const fixtureValue = ['fixture', 'value'].join('-');
    const fetch = vi.fn(async () => new Response('private response', { status: 401 }));
    const result = loadCapabilityRefs(
      { secured: { type: 'skill', source: 'github:example/secure-repo', ref: 'v1' } },
      root,
      { cacheDir: path.join(root, 'cache'), fetch: fetch as typeof globalThis.fetch, githubToken: fixtureValue },
    );
    await expect(result).rejects.toThrow(/401.*authorization.*GITHUB_TOKEN.*gh auth login/i);
    await expect(result).rejects.not.toThrow(new RegExp(`${fixtureValue}|example|private response`));
  });

  it('fails read-only resolution before fetching or creating an uncached remote source', async () => {
    const root = tempDir();
    const cacheDir = path.join(root, 'cache');
    const fetchSpy = vi.fn();

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir,
          fetch: fetchSpy as unknown as typeof fetch,
          readOnly: true,
        },
      ),
    ).rejects.toThrow('populated cache');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fs.existsSync(cacheDir)).toBe(false);
  });

  it('forceRefresh bypasses the github: cache and re-fetches', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-v1', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-v1',
    ]);
    const archive = fs.readFileSync(archivePath);
    const fetchSpy = vi.fn(async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      }),
    );
    const ref = {
      source: 'github:example/neutral-repo',
      ref: 'v1.0.0',
      path: 'skill',
      type: 'skill' as const,
    };
    const cacheDir = path.join(root, 'cache');

    await loadCapabilityRefs({ 'neutral-skill': ref }, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
    });
    await loadCapabilityRefs({ 'neutral-skill': ref }, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
      forceRefresh: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
  }, 30_000);

  it('forceRefresh as a name set only bypasses the cache for the named Capability', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-v1', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-v1',
    ]);
    const archive = fs.readFileSync(archivePath);
    const fetchSpy = vi.fn(async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      }),
    );
    const refs = {
      a: {
        source: 'github:example/neutral-repo-a',
        ref: 'v1.0.0',
        path: 'skill',
        type: 'skill' as const,
      },
      b: {
        source: 'github:example/neutral-repo-b',
        ref: 'v1.0.0',
        path: 'skill',
        type: 'skill' as const,
      },
    };
    const cacheDir = path.join(root, 'cache');

    await loadCapabilityRefs(refs, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
    });
    fetchSpy.mockClear();
    await loadCapabilityRefs(refs, root, {
      cacheDir,
      fetch: fetchSpy as unknown as typeof fetch,
      forceRefresh: new Set(['a']),
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toContain('neutral-repo-a');
  }, 30_000);

  it('reuses the local cache for npm: sources instead of re-running npm pack', async () => {
    const root = tempDir();
    const cacheDir = path.join(root, 'cache');
    const ref = {
      source: 'npm:@ai-jue-test/does-not-exist@9.9.9',
      type: 'mcp' as const,
    };
    const destination = capabilityCacheDestination(ref, cacheDir);
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(
      path.join(destination, 'mcp.json'),
      JSON.stringify({ servers: { neutral: { command: 'npx', args: ['-y', 'neutral'] } } }),
    );

    const result = await loadCapabilityRefs({ neutral: ref }, root, {
      cacheDir,
    });

    expect(result.config.mcp?.servers?.neutral).toEqual({
      command: 'npx',
      args: ['-y', 'neutral'],
    });
  });

  it.each([
    'npm:neutral-package',
    'npm:neutral-package@latest',
    'npm:neutral-package@^1.0.0',
  ])('rejects floating npm identity %s before consulting the cache', async (source) => {
    const root = tempDir();
    await expect(
      loadCapabilityRefs(
        { neutral: { source, type: 'mcp' } },
        root,
        { cacheDir: path.join(root, 'cache'), readOnly: true },
      ),
    ).rejects.toThrow('exact version');
  });

  it('rejects floating github refs in frozen mode', async () => {
    const root = tempDir();
    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            type: 'skill',
          },
        },
        root,
        { frozen: true, fetch: (async () => new Response()) as typeof fetch },
      ),
    ).rejects.toThrow('requires github');
  });

  it.each(['mcp.json', 'package.json'])('selects only the named HTTP server from %s', async file => {
    const root = tempDir();
    const handbook = { type: 'http', url: 'https://handbook.example.invalid/mcp', scope: 'project' };
    const mcp = { servers: { handbook, local: { command: 'node' } } };
    fs.writeFileSync(path.join(root, file), JSON.stringify(file === 'mcp.json' ? mcp : { ai: { mcp } }));
    const result = await loadCapabilityRefs({ handbook: { type: 'mcp', source: 'file:.' } }, root);
    expect(result.config.mcp).toEqual({ servers: { handbook } });
  });

  it.each([
    { servers: { other: { command: 'node' } } },
    { servers: { handbook: null } },
    { servers: null },
    { mcp: { servers: {} } },
    { ai: { mcp: {} } },
    { mcpServers: { handbook: { command: 'node' } } },
  ])('rejects a missing or invalid named server even if the package exposes a bin (%j)', async declaration => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({
      name: 'team-fixture', bin: 'server.js', ...declaration,
    }));
    await expect(loadCapabilityRefs({ handbook: { type: 'mcp', source: 'file:.' } }, root))
      .rejects.toThrow(/handbook.*server/);
  });

  it('rejects literal MCP credentials from a converted source', async () => {
    const root = tempDir();
    const sourceDir = path.join(root, 'mcp-source');
    fs.mkdirSync(sourceDir);
    fs.writeFileSync(
      path.join(sourceDir, 'mcp.json'),
      JSON.stringify({
        servers: {
          neutral: {
            command: 'node',
            env: { API_TOKEN: 'literal-value' },
          },
        },
      }),
    );

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'file:./mcp-source',
            type: 'mcp',
          },
        },
        root,
      ),
    ).rejects.toThrow('runtime environment variable');
  });

  it('rejects archive symbolic links before extraction', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repository');
    fs.mkdirSync(archiveRoot, { recursive: true });
    fs.symlinkSync('/tmp', path.join(archiveRoot, 'unsafe-link'));
    const archivePath = path.join(root, 'unsafe.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repository',
    ]);
    const archive = fs.readFileSync(archivePath);

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir: path.join(root, 'cache'),
          fetch: (async () => new Response(archive)) as typeof fetch,
        },
      ),
    ).rejects.toThrow('symbolic or hard links');
  }, 60_000);

  it.each([
    ['rule' as const, 'rules' as const],
    ['command' as const, 'commands' as const],
    ['agent' as const, 'agents' as const],
  ])('loads a file: %s Capability as exactly one leaf', async (type, section) => {
    const root = tempDir();
    const sourceDir = path.join(root, 'capabilities', 'neutral');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(
      path.join(sourceDir, 'prompt.md'),
      '---\ndescription: Neutral fixture\n---\nUse the neutral workflow.',
    );

    const result = await loadCapabilityRefs(
      { neutral: { source: 'file:./capabilities/neutral', type } },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    const leaves = (result.config as any)[section];
    expect(Object.keys(leaves)).toEqual(['neutral']);
    expect(leaves.neutral.content).toContain('neutral workflow');
  });

  it('loads a file: hook Capability as exactly one leaf', async () => {
    const root = tempDir();
    const sourceDir = path.join(root, 'capabilities', 'neutral-hook');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(path.join(sourceDir, 'prompt.md'), 'echo neutral');

    const result = await loadCapabilityRefs(
      { 'neutral-hook': { source: 'file:./capabilities/neutral-hook', type: 'hook' } },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    expect(Object.keys(result.config.hooks ?? {})).toEqual(['neutral-hook']);
    expect(result.config.hooks?.['neutral-hook']).toBe('echo neutral');
  });

  it('does not let a single CapabilityRef expand into multiple leaves even when the source directory has sibling asset folders', async () => {
    const root = tempDir();
    const sourceDir = path.join(root, 'capabilities', 'neutral');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(
      path.join(sourceDir, 'prompt.md'),
      '---\ndescription: Neutral fixture\n---\nUse the neutral workflow.',
    );
    // A sibling capability-shaped directory next to the referenced source must
    // never be picked up by a single `rule` CapabilityRef.
    fs.mkdirSync(path.join(root, 'capabilities', 'other'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'capabilities', 'other', 'prompt.md'),
      'Should not be loaded.',
    );

    const result = await loadCapabilityRefs(
      { neutral: { source: 'file:./capabilities/neutral', type: 'rule' } },
      root,
      { cacheDir: path.join(root, 'cache') },
    );

    expect(Object.keys(result.config.rules ?? {})).toEqual(['neutral']);
  });

  it('keeps default archive caches in the explicitly selected user runtime', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-main', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-main',
    ]);
    const archive = fs.readFileSync(archivePath);
    const mockFetch = async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      });
    const envCacheDir = path.join(fs.realpathSync(root), 'env-cache');
    const previousEnv = process.env.JUE_HOME;
    process.env.JUE_HOME = envCacheDir;

    try {
      const result = await loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            ref: 'main',
            path: 'skill',
            type: 'skill',
          },
        },
        root,
        { fetch: mockFetch as typeof fetch },
      );

      expect(result.config.skills?.['neutral-skill']).toBeDefined();
      expect(fs.existsSync(envCacheDir)).toBe(true);
      expect(fs.readdirSync(path.join(envCacheDir, 'cache', 'github')).length).toBeGreaterThan(0);
    } finally {
      if (previousEnv === undefined) delete process.env.JUE_HOME;
      else process.env.JUE_HOME = previousEnv;
    }
  }, 30_000);

  it('verifies SRI integrity on github: fresh fetch and cache hits, blocking mismatches', async () => {
    const root = tempDir();
    const archiveRoot = path.join(root, 'archive', 'neutral-repo-v1', 'skill');
    writeSkill(archiveRoot);
    const archivePath = path.join(root, 'fixture.tgz');
    execFileSync('tar', [
      '-czf',
      archivePath,
      '-C',
      path.join(root, 'archive'),
      'neutral-repo-v1',
    ]);
    const archive = fs.readFileSync(archivePath);
    const validSha256 = sri(archive, 'sha256');
    const validSha512 = sri(archive, 'sha512');
    const wrongSha256 = sri(Buffer.from('tampered-archive-bytes'), 'sha256');
    const fetchSpy = vi.fn(async () =>
      new Response(archive, {
        status: 200,
        headers: { 'content-type': 'application/gzip' },
      }),
    );
    const badCacheDir = path.join(root, 'cache-bad');

    // Wrong integrity must reject fresh fetch without populating the cache.
    await expect(
      loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            path: 'skill',
            type: 'skill',
            integrity: wrongSha256,
          },
        },
        root,
        { cacheDir: badCacheDir, fetch: fetchSpy as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/failed integrity verification/);
    expect(fs.existsSync(badCacheDir)).toBe(false);

    // Invalid/unsupported integrity syntax must reject before fetching.
    fetchSpy.mockClear();
    await expect(
      loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            path: 'skill',
            type: 'skill',
            integrity: 'md5-AAAAAAAAAAAAAAAAAAAAAA==',
          },
        },
        root,
        { cacheDir: badCacheDir, fetch: fetchSpy as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/invalid or unsupported integrity/);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Correct integrity succeeds on fresh fetch and on cache hit (including readOnly).
    const cacheDir = path.join(root, 'cache-good');
    const first = await loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'github:example/neutral-repo',
          ref: 'v1.0.0',
          path: 'skill',
          type: 'skill',
          integrity: validSha256,
        },
      },
      root,
      { cacheDir, fetch: fetchSpy as unknown as typeof fetch },
    );
    expect(first.config.skills?.['neutral-skill']?.content).toContain('neutral workflow');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const cached = await loadCapabilityRefs(
      {
        'neutral-skill': {
          source: 'github:example/neutral-repo',
          ref: 'v1.0.0',
          path: 'skill',
          type: 'skill',
          integrity: validSha512,
        },
      },
      root,
      { cacheDir, fetch: fetchSpy as unknown as typeof fetch, readOnly: true },
    );
    expect(cached.config.skills?.['neutral-skill']?.content).toContain('neutral workflow');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Wrong integrity on cache hit (both normal and readOnly) must block without re-fetching.
    await expect(
      loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            path: 'skill',
            type: 'skill',
            integrity: wrongSha256,
          },
        },
        root,
        { cacheDir, fetch: fetchSpy as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/failed integrity verification/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Tampering with the cached source.tgz must also fail integrity verification on cache hit.
    const dest = capabilityCacheDestination(
      { source: 'github:example/neutral-repo', ref: 'v1.0.0', path: 'skill' },
      cacheDir,
    );
    fs.writeFileSync(path.join(dest, 'source.tgz'), Buffer.from('corrupted-cache'));
    await expect(
      loadCapabilityRefs(
        {
          'neutral-skill': {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            path: 'skill',
            type: 'skill',
            integrity: validSha256,
          },
        },
        root,
        { cacheDir, fetch: fetchSpy as unknown as typeof fetch, readOnly: true },
      ),
    ).rejects.toThrow(/failed integrity verification/);
  }, 30_000);

  it('verifies SRI integrity on npm: local tarballs and npm: cache hits', async () => {
    const root = tempDir();
    const packageDir = path.join(root, 'package');
    fs.mkdirSync(packageDir);
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({
        name: 'neutral-mcp-integrity',
        version: '1.0.0',
        bin: { neutral: 'server.js' },
      }),
    );
    fs.writeFileSync(path.join(packageDir, 'server.js'), '');
    const archivePath = path.join(root, 'neutral-mcp-integrity-1.0.0.tgz');
    execFileSync('tar', ['-czf', archivePath, '-C', root, 'package']);
    const archiveBytes = fs.readFileSync(archivePath);
    const validSri = sri(archiveBytes, 'sha256');
    const wrongSri = sri(Buffer.from('wrong-npm-tarball'), 'sha256');

    const badCacheDir = path.join(root, 'npm-cache-bad');
    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: `npm:file:${archivePath}`,
            type: 'mcp',
            integrity: wrongSri,
          },
        },
        root,
        { cacheDir: badCacheDir },
      ),
    ).rejects.toThrow(/failed integrity verification/);
    expect(fs.existsSync(badCacheDir)).toBe(false);

    const cacheDir = path.join(root, 'npm-cache-good');
    const loaded = await loadCapabilityRefs(
      {
        neutral: {
          source: `npm:file:${archivePath}`,
          type: 'mcp',
          integrity: validSri,
        },
      },
      root,
      { cacheDir },
    );
    expect(loaded.config.mcp?.servers?.neutral?.command).toBe('npx');

    // Verify readOnly cache hit passes with matching integrity and fails with mismatched integrity.
    const cachedHit = await loadCapabilityRefs(
      {
        neutral: {
          source: `npm:file:${archivePath}`,
          type: 'mcp',
          integrity: validSri,
        },
      },
      root,
      { cacheDir, readOnly: true },
    );
    expect(cachedHit.config.mcp?.servers?.neutral?.command).toBe('npx');

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: `npm:file:${archivePath}`,
            type: 'mcp',
            integrity: wrongSri,
          },
        },
        root,
        { cacheDir, readOnly: true },
      ),
    ).rejects.toThrow(/failed integrity verification/);

    // Verify exact npm:<pkg>@<ver> cache-hit path validates cached .tgz bytes without running npm pack.
    const exactRef = {
      source: 'npm:@ai-jue-test/integrity-cached@1.0.0' as const,
      type: 'mcp' as const,
      integrity: validSri,
    };
    const exactDest = capabilityCacheDestination(exactRef, cacheDir);
    fs.mkdirSync(exactDest, { recursive: true });
    fs.writeFileSync(
      path.join(exactDest, 'mcp.json'),
      JSON.stringify({ servers: { neutral: { command: 'npx', args: ['-y', 'neutral'] } } }),
    );
    fs.writeFileSync(`${exactDest}.tgz`, archiveBytes);

    const exactHit = await loadCapabilityRefs({ neutral: exactRef }, root, {
      cacheDir,
    });
    expect(exactHit.config.mcp?.servers?.neutral).toEqual({
      command: 'npx',
      args: ['-y', 'neutral'],
    });

    await expect(
      loadCapabilityRefs(
        { neutral: { ...exactRef, integrity: wrongSri } },
        root,
        { cacheDir },
      ),
    ).rejects.toThrow(/failed integrity verification/);
  }, 30_000);

  it('rejects archive entries containing backslashes before extraction', async () => {
    const root = tempDir();
    const archive = createRawTgz([
      {
        name: 'neutral-repo/sub\\evil.txt',
        content: Buffer.from('backslash payload'),
      },
    ]);
    const cacheDir = path.join(root, 'cache');

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir,
          fetch: (async () => new Response(archive)) as typeof fetch,
        },
      ),
    ).rejects.toThrow(/invalid or unsafe path/);

    const dest = capabilityCacheDestination(
      { source: 'github:example/neutral-repo', ref: 'v1.0.0' },
      cacheDir,
    );
    expect(fs.existsSync(path.join(dest, 'unpacked'))).toBe(false);
  }, 30_000);

  it.each([
    ['character device', '3', 1, 3],
    ['block device', '4', 8, 0],
    ['FIFO pipe', '6', undefined, undefined],
  ])('rejects archive %s entries before extraction', async (_label, typeflag, devmajor, devminor) => {
    const root = tempDir();
    const archive = createRawTgz([
      {
        name: 'neutral-repo/SKILL.md',
        content: Buffer.from('---\ndescription: fixture\n---\nBody'),
      },
      {
        name: 'neutral-repo/special-node',
        typeflag,
        devmajor,
        devminor,
      },
    ]);
    const cacheDir = path.join(root, 'cache');

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir,
          fetch: (async () => new Response(archive)) as typeof fetch,
        },
      ),
    ).rejects.toThrow(/device or FIFO/);

    const dest = capabilityCacheDestination(
      { source: 'github:example/neutral-repo', ref: 'v1.0.0' },
      cacheDir,
    );
    expect(fs.existsSync(path.join(dest, 'unpacked'))).toBe(false);
  }, 30_000);

  it('aborts and rejects github: fetch when fetchTimeoutMs elapses', async () => {
    const root = tempDir();
    let receivedSignal: AbortSignal | undefined;
    const hangingFetch = vi.fn(
      (_input: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          receivedSignal = init?.signal ?? undefined;
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'));
          });
        }),
    );

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir: path.join(root, 'cache'),
          fetch: hangingFetch as unknown as typeof fetch,
          fetchTimeoutMs: 50,
        },
      ),
    ).rejects.toThrow(/Timed out fetching github: Capability archive/);

    expect(receivedSignal).toBeInstanceOf(AbortSignal);
    expect(receivedSignal?.aborted).toBe(true);
  });

  it('rejects oversized github: archives by Content-Length and while streaming', async () => {
    const root = tempDir();

    // 1. Declared Content-Length over limit fails before reading body.
    let streamReadCount = 0;
    const declaredOversizeFetch = vi.fn(async () => {
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            streamReadCount += 1;
            controller.enqueue(new Uint8Array(1024));
          },
        },
        { highWaterMark: 0 },
      );
      return new Response(body, {
        status: 200,
        headers: { 'content-length': '2048' },
      });
    });

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir: path.join(root, 'cache-header'),
          fetch: declaredOversizeFetch as unknown as typeof fetch,
          maxArchiveBytes: 1024,
        },
      ),
    ).rejects.toThrow(/exceeds maximum allowed size/);
    expect(streamReadCount).toBe(0);

    // 2. Chunked stream without Content-Length stops once cumulative bytes exceed maxArchiveBytes.
    let chunksEmitted = 0;
    const streamingOversizeFetch = vi.fn(async () => {
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          chunksEmitted += 1;
          if (chunksEmitted > 20) {
            controller.close();
            return;
          }
          controller.enqueue(new Uint8Array(512));
        },
      });
      return new Response(body, { status: 200 });
    });

    await expect(
      loadCapabilityRefs(
        {
          neutral: {
            source: 'github:example/neutral-repo',
            ref: 'v1.0.0',
            type: 'skill',
          },
        },
        root,
        {
          cacheDir: path.join(root, 'cache-stream'),
          fetch: streamingOversizeFetch as unknown as typeof fetch,
          maxArchiveBytes: 1024,
        },
      ),
    ).rejects.toThrow(/exceeds maximum allowed size/);
    expect(chunksEmitted).toBeLessThan(20);
  });
});
