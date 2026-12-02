import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ArtifactChange,
  assertArtifactChange,
  assertConfirmation,
  hashArtifactContent,
  hashArtifactDirectory,
} from '../src/artifact-change';

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-artifact-change-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function baseChange(overrides: Partial<ArtifactChange> = {}): ArtifactChange {
  return {
    target: 'claude-code',
    kind: 'update',
    ownership: 'managed-block',
    scope: 'project',
    path: '.claude/CLAUDE.md',
    beforeHash: hashArtifactContent('old'),
    afterHash: hashArtifactContent('new'),
    content: 'new',
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
    ...overrides,
  };
}

describe('assertArtifactChange', () => {
  it('accepts a well-formed change for each kind', () => {
    expect(() => assertArtifactChange(baseChange())).not.toThrow();
    expect(() =>
      assertArtifactChange(baseChange({ kind: 'create', beforeHash: null })),
    ).not.toThrow();
    expect(() =>
      assertArtifactChange(
        baseChange({ kind: 'delete', afterHash: null, content: undefined }),
      ),
    ).not.toThrow();
  });

  it('accepts an encoded-object content matching afterHash', () => {
    const content = { content: Buffer.from('binary').toString('base64'), encoding: 'base64' as const };
    expect(() =>
      assertArtifactChange(
        baseChange({ afterHash: hashArtifactContent(Buffer.from('binary')), content }),
      ),
    ).not.toThrow();
  });

  it('rejects a "create" that still carries a beforeHash', () => {
    expect(() => assertArtifactChange(baseChange({ kind: 'create' }))).toThrow(
      'beforeHash must be null',
    );
  });

  it('rejects a "delete" that still carries an afterHash', () => {
    expect(() =>
      assertArtifactChange(baseChange({ kind: 'delete', beforeHash: null })),
    ).toThrow('afterHash must be null');
  });

  it('rejects a "delete" that still carries content', () => {
    expect(() =>
      assertArtifactChange(
        baseChange({ kind: 'delete', beforeHash: null, afterHash: null }),
      ),
    ).toThrow('content must be absent');
  });

  it('rejects a "create"/"update" missing content', () => {
    expect(() =>
      assertArtifactChange(baseChange({ content: undefined })),
    ).toThrow('content must be present');
  });

  it('rejects content whose hash does not match afterHash', () => {
    expect(() =>
      assertArtifactChange(baseChange({ content: 'not-new' })),
    ).toThrow('afterHash must match the hash of ArtifactChange.content');
  });

  it('rejects a content value that is neither a string nor an encoded object', () => {
    expect(() =>
      assertArtifactChange(baseChange({ content: 42 as any })),
    ).toThrow('must be a string or { content, encoding }');
  });

  it('accepts explicit owned keys for merged-key changes', () => {
    expect(() => assertArtifactChange(baseChange({
      ownership: 'merged-keys',
      ownedKeys: ['hooks', 'mcp'],
    }))).not.toThrow();
  });

  it.each([
    ['empty', []],
    ['duplicate', ['hooks', 'hooks']],
    ['unsafe', ['__proto__']],
    ['non-string', ['hooks', 1]],
  ])('rejects %s ownedKeys', (_label, ownedKeys) => {
    expect(() => assertArtifactChange(baseChange({
      ownership: 'merged-keys',
      ownedKeys: ownedKeys as any,
    }))).toThrow(/ownedKeys/);
  });

  it('rejects ownedKeys on non-merged ownership', () => {
    expect(() => assertArtifactChange(baseChange({ ownedKeys: ['hooks'] }))).toThrow(
      'only valid when ownership is "merged-keys"',
    );
  });

  it('rejects an "update" missing either hash', () => {
    expect(() =>
      assertArtifactChange(baseChange({ beforeHash: null })),
    ).toThrow('must both be set');
  });

  it.each([
    ['kind', 'not-a-kind'],
    ['ownership', 'shared'],
    ['scope', 'global'],
    ['risk', 'critical'],
    ['atomicState', 'unknown'],
  ])('rejects an invalid %s enum value', (field, value) => {
    expect(() => assertArtifactChange(baseChange({ [field]: value } as any))).toThrow();
  });

  it('rejects an absolute path', () => {
    expect(() =>
      assertArtifactChange(baseChange({ path: '/etc/passwd' })),
    ).toThrow('safe artifact-root-relative path');
  });

  it('rejects a path that escapes the project via traversal', () => {
    expect(() =>
      assertArtifactChange(baseChange({ path: '../outside/CLAUDE.md' })),
    ).toThrow('safe artifact-root-relative path');
  });

  it('rejects a non-boolean requiresApproval', () => {
    expect(() =>
      assertArtifactChange(baseChange({ requiresApproval: 'yes' as any })),
    ).toThrow('requiresApproval must be a boolean');
  });
});

describe('hashArtifactContent', () => {
  it('is deterministic for identical content', () => {
    expect(hashArtifactContent('same')).toBe(hashArtifactContent('same'));
  });

  it('differs for different content', () => {
    expect(hashArtifactContent('a')).not.toBe(hashArtifactContent('b'));
  });
});

describe('hashArtifactDirectory', () => {
  it('is deterministic and sensitive to nested content and names', () => {
    const left = tempDir();
    const right = tempDir();
    for (const root of [left, right]) {
      fs.mkdirSync(path.join(root, 'nested', 'empty'), { recursive: true });
      fs.writeFileSync(path.join(root, 'nested', 'guide.md'), 'guide');
    }
    expect(hashArtifactDirectory(left)).toBe(hashArtifactDirectory(right));

    fs.writeFileSync(path.join(right, 'nested', 'guide.md'), 'changed');
    expect(hashArtifactDirectory(left)).not.toBe(hashArtifactDirectory(right));

    fs.writeFileSync(path.join(right, 'nested', 'guide.md'), 'guide');
    fs.renameSync(path.join(right, 'nested', 'guide.md'), path.join(right, 'nested', 'renamed.md'));
    expect(hashArtifactDirectory(left)).not.toBe(hashArtifactDirectory(right));
  });

  it('length-prefixes fields so different trees cannot serialize identically', () => {
    const left = tempDir();
    const right = tempDir();
    fs.writeFileSync(path.join(left, 'a'), Buffer.from([120, 0, 102, 58, 98, 0, 121]));
    fs.writeFileSync(path.join(right, 'a'), Buffer.from([120]));
    fs.writeFileSync(path.join(right, 'b'), Buffer.from([121]));

    expect(hashArtifactDirectory(left)).not.toBe(hashArtifactDirectory(right));
  });

  it('distinguishes a root symlink from a real directory with identical content', () => {
    const root = tempDir();
    const target = path.join(root, 'target');
    const link = path.join(root, 'link');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'file.md'), 'same');
    fs.symlinkSync(target, link, 'dir');

    expect(hashArtifactDirectory(link)).not.toBe(hashArtifactDirectory(target));
  });

  it('hashes raw symlink target bytes without lossy string decoding', () => {
    const root = tempDir();
    const target = path.join(root, 'target');
    const link = path.join(root, 'link');
    fs.mkdirSync(target);
    fs.symlinkSync(target, link, 'dir');
    const targets = [Buffer.from([0x80]), Buffer.from([0x81])];
    let index = 0;
    vi.spyOn(fs, 'readlinkSync').mockImplementation(((_path, options) => {
      const bytes = targets[index++];
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding === 'buffer' ? bytes : bytes.toString('utf8');
    }) as typeof fs.readlinkSync);

    expect(hashArtifactDirectory(link)).not.toBe(hashArtifactDirectory(link));
  });

  it('hashes raw nested symlink target bytes without lossy string decoding', () => {
    const root = tempDir();
    const target = path.join(root, 'target');
    fs.mkdirSync(target);
    fs.symlinkSync(target, path.join(root, 'link'), 'dir');
    const targets = [Buffer.from([0x80]), Buffer.from([0x81])];
    let index = 0;
    vi.spyOn(fs, 'readlinkSync').mockImplementation(((_path, options) => {
      const bytes = targets[index++];
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding === 'buffer' ? bytes : bytes.toString('utf8');
    }) as typeof fs.readlinkSync);

    expect(hashArtifactDirectory(root)).not.toBe(hashArtifactDirectory(root));
  });

  it('fails closed on unsupported special file types', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'special'), 'fixture');
    const originalLstat = fs.lstatSync.bind(fs);
    vi.spyOn(fs, 'lstatSync').mockImplementation(((candidate: fs.PathLike) => {
      const stat = originalLstat(candidate);
      if (String(candidate).endsWith('special')) {
        return {
          isSymbolicLink: () => false,
          isDirectory: () => false,
          isFile: () => false,
        } as fs.Stats;
      }
      return stat;
    }) as typeof fs.lstatSync);

    expect(() => hashArtifactDirectory(root)).toThrow('Unsupported special file type');
  });
});

describe('assertConfirmation', () => {
  it('accepts unconfirmed and failed without evidence', () => {
    expect(() =>
      assertConfirmation({ target: 'claude-code', status: 'unconfirmed' }),
    ).not.toThrow();
    expect(() =>
      assertConfirmation({ target: 'claude-code', status: 'failed' }),
    ).not.toThrow();
  });

  it('rejects "confirmed" without evidence', () => {
    expect(() =>
      assertConfirmation({ target: 'claude-code', status: 'confirmed' }),
    ).toThrow('requires non-empty evidence');
  });

  it('accepts "confirmed" with evidence', () => {
    expect(() =>
      assertConfirmation({
        target: 'claude-code',
        status: 'confirmed',
        evidence: 'claude plugin validate: 0 errors',
      }),
    ).not.toThrow();
  });
});
