import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyChangesOrThrow,
  applyExecution,
  applyExecutionBatch,
  checkExecution,
  planExecution,
} from '../src/core-executor';
import { ArtifactChange, hashArtifactContent, hashArtifactDirectory } from '../src/artifact-change';

const tempDirs: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-core-executor-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createChange(overrides: Partial<ArtifactChange> = {}): ArtifactChange {
  return {
    target: 'claude-code',
    kind: 'create',
    ownership: 'full',
    scope: 'project',
    path: 'notes.md',
    beforeHash: null,
    afterHash: hashArtifactContent('hello'),
    content: 'hello',
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
    ...overrides,
  };
}

describe('planExecution', () => {
  it('classifies a brand-new create as pending with zero writes', () => {
    const root = tempDir();
    const plan = planExecution(root, [createChange()]);
    expect(plan.pending).toHaveLength(1);
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.unauthorized).toHaveLength(0);
    expect(fs.existsSync(path.join(root, 'notes.md'))).toBe(false);
  });

  it('reports no pending work once the file already matches afterHash', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'hello');
    const plan = planExecution(root, [createChange()]);
    expect(plan.pending).toHaveLength(0);
    expect(plan.conflicts).toHaveLength(0);
  });

  it('flags drift when an update\'s beforeHash no longer matches the on-disk file', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'tampered');
    const change = createChange({
      kind: 'update',
      beforeHash: hashArtifactContent('hello'),
      afterHash: hashArtifactContent('world'),
      content: 'world',
    });
    const plan = planExecution(root, [change]);
    expect(plan.conflicts).toEqual([
      {
        path: 'notes.md',
        reason: 'modified',
        expectedHash: hashArtifactContent('hello'),
        actualHash: hashArtifactContent('tampered'),
      },
    ]);
  });

  it('flags drift when a create collides with a file that unexpectedly already exists', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'someone else wrote this');
    const plan = planExecution(root, [createChange()]);
    expect(plan.conflicts).toEqual([
      {
        path: 'notes.md',
        reason: 'unexpected-exists',
        expectedHash: null,
        actualHash: hashArtifactContent('someone else wrote this'),
      },
    ]);
  });

  it('flags drift when an update/delete target is missing on disk', () => {
    const root = tempDir();
    const change = createChange({
      kind: 'update',
      beforeHash: hashArtifactContent('hello'),
      afterHash: hashArtifactContent('world'),
      content: 'world',
    });
    const plan = planExecution(root, [change]);
    expect(plan.conflicts).toEqual([
      { path: 'notes.md', reason: 'missing', expectedHash: hashArtifactContent('hello'), actualHash: null },
    ]);
  });

  it('rejects special file targets before reading their content', () => {
    const root = tempDir();
    const specialPath = path.join(root, 'special');
    fs.writeFileSync(specialPath, 'fixture');
    const realSpecialPath = fs.realpathSync(specialPath);
    const originalLstat = fs.lstatSync.bind(fs);
    vi.spyOn(fs, 'lstatSync').mockImplementation(((candidate: fs.PathLike) => {
      const stat = originalLstat(candidate);
      if (String(candidate) === realSpecialPath) {
        return {
          isSymbolicLink: () => false,
          isDirectory: () => false,
          isFile: () => false,
        } as fs.Stats;
      }
      return stat;
    }) as typeof fs.lstatSync);
    const readSpy = vi.spyOn(fs, 'readFileSync');

    expect(() => planExecution(root, [createChange({
      kind: 'delete',
      path: 'special',
      beforeHash: hashArtifactContent('fixture'),
      afterHash: null,
      content: undefined,
    })])).toThrow('Unsupported special file type');
    expect(readSpy).not.toHaveBeenCalledWith(specialPath);
  });

  it('blocks a directory delete when nested content changes after planning', () => {
    const root = tempDir();
    const itemDir = path.join(root, 'skills', 'old-skill');
    fs.mkdirSync(path.join(itemDir, 'references'), { recursive: true });
    fs.writeFileSync(path.join(itemDir, 'references', 'guide.md'), 'original');
    const change = createChange({
      kind: 'delete',
      path: 'skills/old-skill',
      beforeHash: hashArtifactDirectory(itemDir),
      afterHash: null,
      content: undefined,
    });

    expect(planExecution(root, [change]).pending).toEqual([change]);
    fs.writeFileSync(path.join(itemDir, 'references', 'guide.md'), 'tampered');

    const result = applyExecution(root, [change]);
    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts).toEqual([
      {
        path: 'skills/old-skill',
        reason: 'modified',
        expectedHash: change.beforeHash,
        actualHash: hashArtifactDirectory(itemDir),
      },
    ]);
    expect(fs.readFileSync(path.join(itemDir, 'references', 'guide.md'), 'utf8')).toBe('tampered');
  });

  it('preflights the whole batch so a later conflict prevents an earlier delete', () => {
    const root = tempDir();
    const cleanDir = path.join(root, 'skills', 'clean');
    const driftDir = path.join(root, 'skills', 'drift');
    fs.mkdirSync(cleanDir, { recursive: true });
    fs.mkdirSync(driftDir, { recursive: true });
    fs.writeFileSync(path.join(cleanDir, 'SKILL.md'), 'clean');
    fs.writeFileSync(path.join(driftDir, 'SKILL.md'), 'original');
    const changes = [
      createChange({
        kind: 'delete',
        path: 'skills/clean',
        beforeHash: hashArtifactDirectory(cleanDir),
        afterHash: null,
        content: undefined,
      }),
      createChange({
        kind: 'delete',
        path: 'skills/drift',
        beforeHash: hashArtifactDirectory(driftDir),
        afterHash: null,
        content: undefined,
      }),
    ];

    expect(planExecution(root, changes).pending).toEqual(changes);
    fs.writeFileSync(path.join(driftDir, 'SKILL.md'), 'tampered');

    const result = applyExecution(root, changes);
    expect(result.status).toBe('blocked-conflict');
    expect(result.results).toEqual([]);
    expect(fs.readFileSync(path.join(cleanDir, 'SKILL.md'), 'utf8')).toBe('clean');
    expect(fs.readFileSync(path.join(driftDir, 'SKILL.md'), 'utf8')).toBe('tampered');
  });

  it('blocks when a planned directory root is replaced by a symlink', () => {
    const root = tempDir();
    const itemDir = path.join(root, 'skills', 'old-skill');
    const backupDir = path.join(root, 'skills', 'backup');
    fs.mkdirSync(itemDir, { recursive: true });
    fs.writeFileSync(path.join(itemDir, 'SKILL.md'), 'original');
    const change = createChange({
      kind: 'delete',
      path: 'skills/old-skill',
      beforeHash: hashArtifactDirectory(itemDir),
      afterHash: null,
      content: undefined,
    });

    expect(planExecution(root, [change]).pending).toEqual([change]);
    fs.renameSync(itemDir, backupDir);
    fs.symlinkSync(backupDir, itemDir, 'dir');

    const result = applyExecution(root, [change]);
    expect(result.status).toBe('blocked-conflict');
    expect(fs.lstatSync(itemDir).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(path.join(backupDir, 'SKILL.md'), 'utf8')).toBe('original');
  });

  it('routes a requiresApproval change to unauthorized unless its path is authorized', () => {
    const root = tempDir();
    const change = createChange({ requiresApproval: true });
    const blocked = planExecution(root, [change]);
    expect(blocked.unauthorized).toEqual([change]);
    expect(blocked.pending).toHaveLength(0);

    const allowed = planExecution(root, [change], { authorizedTargets: new Set(['notes.md']) });
    expect(allowed.unauthorized).toHaveLength(0);
    expect(allowed.pending).toEqual([change]);
  });

  it('rejects changes whose scope does not match the authorized apply scope', () => {
    const root = tempDir();
    expect(() =>
      planExecution(root, [createChange({ scope: 'user' })], { expectedScope: 'project' }),
    ).toThrow('scope');
    expect(fs.existsSync(path.join(root, 'notes.md'))).toBe(false);
  });

  it('validates every ArtifactChange before reading from disk', () => {
    const root = tempDir();
    expect(() =>
      planExecution(root, [createChange({ path: '../outside.md' })]),
    ).toThrow('safe artifact-root-relative path');
  });

  it('rejects a target whose existing parent symlink escapes the authorized root', () => {
    const root = tempDir();
    const outside = tempDir();
    fs.symlinkSync(outside, path.join(root, 'escape'), 'dir');

    expect(() =>
      planExecution(root, [createChange({ path: 'escape/notes.md' })]),
    ).toThrow('authorized root');
    expect(fs.existsSync(path.join(outside, 'notes.md'))).toBe(false);
  });

  it.each([
    ['file target', 'dangling.md', 'file'],
    ['directory ancestor', 'dangling/notes.md', 'dir'],
  ] as const)('rejects a dangling symlink at the %s', (_label, changePath, type) => {
    const root = tempDir();
    const linkPath = path.join(root, changePath.split('/')[0]);
    fs.symlinkSync(path.join(root, 'missing-target'), linkPath, type);

    expect(() =>
      planExecution(root, [createChange({ path: changePath })]),
    ).toThrow('dangling symlink');
  });
});

describe('applyExecution', () => {
  it('performs zero writes and reports "no-change" when nothing is pending', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'hello');
    const result = applyExecution(root, [createChange()]);
    expect(result.status).toBe('no-change');
  });

  it('writes pending changes and reports "applied"', () => {
    const root = tempDir();
    const change = createChange();
    const result = applyExecution(root, [change]);
    expect(result.status).toBe('applied');
    expect(fs.readFileSync(path.join(root, 'notes.md'), 'utf8')).toBe('hello');
    expect(result.results).toEqual([{ change: expect.objectContaining({ atomicState: 'applied' }), applied: true }]);
    // The plan's `pending` list still reflects what was applied, so a caller
    // reporting the outcome doesn't see an empty plan for a real write.
    expect(result.pending).toEqual([change]);
  });

  it('blocks with zero writes when a conflict is present, even alongside a clean change', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'tampered.md'), 'not what we expected');
    const changes = [
      createChange({ path: 'clean.md' }),
      createChange({
        path: 'tampered.md',
        kind: 'update',
        beforeHash: hashArtifactContent('expected'),
        afterHash: hashArtifactContent('world'),
        content: 'world',
      }),
    ];
    const result = applyExecution(root, changes);
    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts).toHaveLength(1);
    expect(fs.existsSync(path.join(root, 'clean.md'))).toBe(false);
  });

  it('blocks with zero writes when a change requires approval that was not granted', () => {
    const root = tempDir();
    const result = applyExecution(root, [createChange({ requiresApproval: true })]);
    expect(result.status).toBe('blocked-unauthorized');
    expect(fs.existsSync(path.join(root, 'notes.md'))).toBe(false);
  });

  it('rolls back every change already applied in the batch when a later write fails', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'existing.md'), 'original');
    const changes = [
      createChange({ path: 'existing.md', kind: 'update', beforeHash: hashArtifactContent('original'), afterHash: hashArtifactContent('updated'), content: 'updated' }),
      createChange({ path: 'new.md' }),
      // "broken" already exists as a plain file, so creating a directory at
      // "broken/nested.md" during the write step throws ENOTDIR mid-batch.
      createChange({ path: 'broken/nested.md' }),
    ];
    fs.writeFileSync(path.join(root, 'broken'), 'not a directory');

    const result = applyExecution(root, changes);

    expect(result.status).toBe('rolled-back');
    expect(fs.readFileSync(path.join(root, 'existing.md'), 'utf8')).toBe('original');
    expect(fs.existsSync(path.join(root, 'new.md'))).toBe(false);
  });

  it('removes directories created by a failed batch and preserves pre-existing directories', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'existing-dir'));
    fs.writeFileSync(path.join(root, 'broken'), 'not a directory');
    const changes = [
      createChange({ path: 'existing-dir/new.md' }),
      createChange({ path: 'new-dir/nested/new.md' }),
      createChange({ path: 'broken/nested.md' }),
    ];

    const result = applyExecution(root, changes);

    expect(result.status).toBe('rolled-back');
    expect(fs.existsSync(path.join(root, 'existing-dir'))).toBe(true);
    expect(fs.readdirSync(path.join(root, 'existing-dir'))).toEqual([]);
    expect(fs.existsSync(path.join(root, 'new-dir'))).toBe(false);
  });

  it('rolls back a partial user-scope batch inside the authorized user root', () => {
    const userRoot = tempDir();
    fs.writeFileSync(path.join(userRoot, 'existing.md'), 'original');
    fs.writeFileSync(path.join(userRoot, 'broken'), 'not a directory');
    const changes = [
      createChange({
        scope: 'user',
        path: 'existing.md',
        kind: 'update',
        beforeHash: hashArtifactContent('original'),
        afterHash: hashArtifactContent('updated'),
        content: 'updated',
      }),
      createChange({ scope: 'user', path: 'new.md' }),
      createChange({ scope: 'user', path: 'broken/nested.md' }),
    ];

    const result = applyExecution(userRoot, changes, { expectedScope: 'user' });

    expect(result.status).toBe('rolled-back');
    expect(fs.readFileSync(path.join(userRoot, 'existing.md'), 'utf8')).toBe('original');
    expect(fs.existsSync(path.join(userRoot, 'new.md'))).toBe(false);
  });

  it('second apply of the same changes is idempotent (zero further writes)', () => {
    const root = tempDir();
    applyExecution(root, [createChange()]);
    const mtimeBefore = fs.statSync(path.join(root, 'notes.md')).mtimeMs;
    const second = applyExecution(root, [createChange()]);
    expect(second.status).toBe('no-change');
    expect(fs.statSync(path.join(root, 'notes.md')).mtimeMs).toBe(mtimeBefore);
  });

  it('rolls back a deleted directory tree byte-for-byte including nested files, binary data, and empty subdirectories', () => {
    const root = tempDir();
    const skillDir = path.join(root, 'skills', 'old-skill');
    const nestedRefDir = path.join(skillDir, 'references', 'deep');
    const assetsDir = path.join(skillDir, 'assets');
    const emptySubDir = path.join(skillDir, 'scripts', 'empty-subdir');
    fs.mkdirSync(nestedRefDir, { recursive: true });
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.mkdirSync(emptySubDir, { recursive: true });

    const mainContent = '# Old Skill\nPreserve every single byte.\n';
    const nestedContent = 'Deeply nested guide content.\n';
    const binaryContent = Buffer.from([0x00, 0x01, 0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, 0x0a]);
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), mainContent, 'utf8');
    fs.writeFileSync(path.join(nestedRefDir, 'guide.md'), nestedContent, 'utf8');
    fs.writeFileSync(path.join(assetsDir, 'icon.bin'), binaryContent);
    fs.writeFileSync(path.join(root, 'broken'), 'not a directory');

    const realMkdtempSync = fs.mkdtempSync.bind(fs);
    const createdBackups: string[] = [];
    vi.spyOn(fs, 'mkdtempSync').mockImplementation((...args) => {
      const created = realMkdtempSync(...args);
      createdBackups.push(created);
      return created;
    });

    const result = applyExecution(root, [
      createChange({
        kind: 'delete',
        path: 'skills/old-skill',
        beforeHash: null,
        afterHash: null,
        content: undefined,
      }),
      createChange({
        path: 'skills/new-skill/SKILL.md',
        content: 'replacement',
        afterHash: hashArtifactContent('replacement'),
      }),
      createChange({ path: 'broken/nested.md' }),
    ]);

    expect(result.status).toBe('rolled-back');
    expect(fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8')).toBe(mainContent);
    expect(fs.readFileSync(path.join(nestedRefDir, 'guide.md'), 'utf8')).toBe(nestedContent);
    expect(fs.readFileSync(path.join(assetsDir, 'icon.bin')).equals(binaryContent)).toBe(true);
    expect(fs.statSync(emptySubDir).isDirectory()).toBe(true);
    expect(fs.readdirSync(emptySubDir)).toEqual([]);
    expect(fs.existsSync(path.join(root, 'skills', 'new-skill'))).toBe(false);

    expect(createdBackups).toHaveLength(1);
    const realRoot = fs.realpathSync(root);
    for (const backupDir of createdBackups) {
      expect(path.relative(realRoot, backupDir).startsWith('..')).toBe(true);
      expect(fs.existsSync(backupDir)).toBe(false);
    }
  });

  it('clears remnants written into a deleted directory path before restoring from snapshot', () => {
    const root = tempDir();
    const skillDir = path.join(root, 'skills', 'old-skill');
    const emptySubDir = path.join(skillDir, 'empty-dir');
    fs.mkdirSync(emptySubDir, { recursive: true });
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), 'original-skill', 'utf8');
    fs.writeFileSync(path.join(root, 'broken'), 'not a directory');

    const result = applyExecution(root, [
      createChange({
        kind: 'delete',
        path: 'skills/old-skill',
        beforeHash: null,
        afterHash: null,
        content: undefined,
      }),
      createChange({
        path: 'skills/old-skill/remnant.txt',
        content: 'leftover',
        afterHash: hashArtifactContent('leftover'),
      }),
      createChange({ path: 'broken/nested.md' }),
    ]);

    expect(result.status).toBe('rolled-back');
    expect(fs.existsSync(path.join(skillDir, 'remnant.txt'))).toBe(false);
    expect(fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8')).toBe('original-skill');
    expect(fs.statSync(emptySubDir).isDirectory()).toBe(true);
    expect(fs.readdirSync(emptySubDir)).toEqual([]);
  });

  it('removes the directory and leaves no temporary backups behind when directory deletion succeeds', () => {
    const root = tempDir();
    const skillDir = path.join(root, 'skills', 'old-skill');
    fs.mkdirSync(path.join(skillDir, 'references'), { recursive: true });
    fs.mkdirSync(path.join(skillDir, 'empty-dir'), { recursive: true });
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), 'stale', 'utf8');
    fs.writeFileSync(path.join(skillDir, 'references', 'guide.md'), 'nested', 'utf8');

    const realMkdtempSync = fs.mkdtempSync.bind(fs);
    const createdBackups: string[] = [];
    vi.spyOn(fs, 'mkdtempSync').mockImplementation((...args) => {
      const created = realMkdtempSync(...args);
      createdBackups.push(created);
      return created;
    });

    const result = applyExecution(root, [
      createChange({
        kind: 'delete',
        path: 'skills/old-skill',
        beforeHash: null,
        afterHash: null,
        content: undefined,
      }),
      createChange({
        path: 'skills/new-skill/SKILL.md',
        content: 'fresh',
        afterHash: hashArtifactContent('fresh'),
      }),
    ]);

    expect(result.status).toBe('applied');
    expect(fs.existsSync(skillDir)).toBe(false);
    expect(fs.readFileSync(path.join(root, 'skills', 'new-skill', 'SKILL.md'), 'utf8')).toBe('fresh');
    expect(fs.readdirSync(root)).toEqual(['skills']);
    expect(fs.readdirSync(path.join(root, 'skills'))).toEqual(['new-skill']);

    expect(createdBackups).toHaveLength(1);
    const realRoot = fs.realpathSync(root);
    for (const backupDir of createdBackups) {
      expect(path.relative(realRoot, backupDir).startsWith('..')).toBe(true);
      expect(fs.existsSync(backupDir)).toBe(false);
    }
  });
});

describe('applyExecutionBatch', () => {
  it('retains snapshots across asynchronous verification and rolls back all roots', async () => {
    const firstRoot = tempDir();
    const secondRoot = tempDir();
    fs.writeFileSync(path.join(firstRoot, 'notes.md'), 'original');
    const results = await applyExecutionBatch([
      {
        root: firstRoot,
        changes: [createChange({
          kind: 'update', beforeHash: hashArtifactContent('original'),
          content: 'changed', afterHash: hashArtifactContent('changed'),
        })],
      },
      { root: secondRoot, changes: [createChange()] },
    ], async () => {
      await Promise.resolve();
      expect(fs.readFileSync(path.join(firstRoot, 'notes.md'), 'utf8')).toBe('changed');
      expect(fs.readFileSync(path.join(secondRoot, 'notes.md'), 'utf8')).toBe('hello');
      throw new Error('verification failed');
    });
    expect(results.every(result => result.status === 'rolled-back' && result.error === 'verification failed')).toBe(true);
    expect(fs.readFileSync(path.join(firstRoot, 'notes.md'), 'utf8')).toBe('original');
    expect(fs.existsSync(path.join(secondRoot, 'notes.md'))).toBe(false);
  });

  it('commits when asynchronous verification succeeds', async () => {
    const root = tempDir();
    const results = await applyExecutionBatch([{ root, changes: [createChange()] }], async () => {
      await Promise.resolve();
      expect(fs.readFileSync(path.join(root, 'notes.md'), 'utf8')).toBe('hello');
    });
    expect(results[0].status).toBe('applied');
    expect(fs.readFileSync(path.join(root, 'notes.md'), 'utf8')).toBe('hello');
  });

  it('rolls back every root when a later target fails', () => {
    const firstRoot = tempDir();
    const secondRoot = tempDir();
    fs.writeFileSync(path.join(secondRoot, 'broken'), 'not a directory');

    const result = applyExecutionBatch([
      {
        root: firstRoot,
        changes: [createChange({ path: 'target-a.md', content: 'first', afterHash: hashArtifactContent('first') })],
        options: { expectedScope: 'project' },
      },
      {
        root: secondRoot,
        changes: [createChange({ path: 'broken/target-b.md' })],
        options: { expectedScope: 'project' },
      },
    ]);

    expect(result).toHaveLength(2);
    expect(result.every((entry) => entry.status === 'rolled-back')).toBe(true);
    expect(fs.existsSync(path.join(firstRoot, 'target-a.md'))).toBe(false);
    expect(fs.readFileSync(path.join(secondRoot, 'broken'), 'utf8')).toBe('not a directory');
  });

  it('restores ancestor roots before nested roots after a nested target fails', () => {
    const outerRoot = tempDir();
    const innerRoot = path.join(outerRoot, 'nested');
    fs.mkdirSync(innerRoot);
    fs.writeFileSync(path.join(innerRoot, 'original.md'), 'original');
    fs.writeFileSync(path.join(innerRoot, 'broken'), 'not a directory');

    const result = applyExecutionBatch([
      {
        root: outerRoot,
        changes: [createChange({ path: 'outer.md', content: 'outer', afterHash: hashArtifactContent('outer') })],
      },
      {
        root: innerRoot,
        changes: [createChange({ path: 'broken/new.md' })],
      },
    ]);

    expect(result.every((entry) => entry.status === 'rolled-back')).toBe(true);
    expect(fs.existsSync(path.join(outerRoot, 'outer.md'))).toBe(false);
    expect(fs.readFileSync(path.join(innerRoot, 'original.md'), 'utf8')).toBe('original');
  });
});

describe('checkExecution', () => {
  it('never writes and reports "pending" when changes would be needed', () => {
    const root = tempDir();
    const result = checkExecution(root, [createChange()]);
    expect(result.status).toBe('pending');
    expect(fs.existsSync(path.join(root, 'notes.md'))).toBe(false);
  });

  it('reports "no-change" when the desired state already exists', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'hello');
    const result = checkExecution(root, [createChange()]);
    expect(result.status).toBe('no-change');
  });

  it('reports "blocked-conflict" for on-disk drift', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'tampered');
    const change = createChange({ kind: 'update', beforeHash: hashArtifactContent('hello'), afterHash: hashArtifactContent('world'), content: 'world' });
    const result = checkExecution(root, [change]);
    expect(result.status).toBe('blocked-conflict');
  });
});

describe('ownership enforcement', () => {
  const start = '<!-- AI-JUE:START -->';
  const end = '<!-- AI-JUE:END -->';

  it('allows managed-block updates that preserve user content', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `User notes.\n\n${start}\nOld\n${end}`;
    const after = `User notes.\n\n${start}\nNew\n${end}`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'update',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('applied');
    expect(fs.readFileSync(filePath, 'utf8')).toBe(after);
  });

  it('blocks managed-block updates that modify user content with zero writes', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `User notes.\n\n${start}\nOld\n${end}`;
    const after = `Tampered notes.\n\n${start}\nNew\n${end}`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'update',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts[0]).toMatchObject({ path: 'CLAUDE.md', reason: 'ownership' });
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('blocks deleting a managed-block file that still contains user content', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `User notes.\n\n${start}\nOld\n${end}`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'delete',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: null,
      content: undefined,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('allows deleting a file that contains only the managed block', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `${start}\nOld\n${end}`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'delete',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: null,
      content: undefined,
    })]);

    expect(result.status).toBe('applied');
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it('blocks managed-block updates that change whitespace outside the block', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `User notes.\n\n${start}\nOld\n${end}`;
    const after = `User notes.\n\n\n${start}\nNew\n${end}`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'update',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('blocks moving the managed block through user content', () => {
    const root = tempDir();
    const filePath = path.join(root, 'CLAUDE.md');
    const before = `User notes.\n\n${start}\nOld\n${end}`;
    const after = `${start}\nNew\n${end}\n\nUser notes.`;
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'CLAUDE.md',
      kind: 'update',
      ownership: 'managed-block',
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('allows merged-key updates inside owned keys and preserves unrelated keys', () => {
    const root = tempDir();
    const filePath = path.join(root, 'settings.json');
    const before = JSON.stringify({ hooks: { a: 1 }, user: 'keep' });
    const after = JSON.stringify({ hooks: { a: 2 }, user: 'keep' });
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'update',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('applied');
    expect(JSON.parse(fs.readFileSync(filePath, 'utf8'))).toEqual({ hooks: { a: 2 }, user: 'keep' });
  });

  it('blocks merged-key updates that modify an unowned key with zero writes', () => {
    const root = tempDir();
    const filePath = path.join(root, 'settings.json');
    const before = JSON.stringify({ hooks: { a: 1 }, user: 'keep' });
    const after = JSON.stringify({ hooks: { a: 2 }, user: 'changed' });
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'update',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts[0]).toMatchObject({ path: 'settings.json', reason: 'ownership' });
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('blocks creating merged-key content with an unowned key', () => {
    const root = tempDir();
    const after = JSON.stringify({ hooks: {}, extra: true });

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'create',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.existsSync(path.join(root, 'settings.json'))).toBe(false);
  });

  it('blocks deleting a merged-key document that still has unowned keys', () => {
    const root = tempDir();
    const filePath = path.join(root, 'settings.json');
    const before = JSON.stringify({ hooks: {}, user: 'keep' });
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'delete',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      beforeHash: hashArtifactContent(before),
      afterHash: null,
      content: undefined,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('rejects a YAML scalar root even when the parser returns a Date object', () => {
    const root = tempDir();
    const after = '2020-01-01';

    const result = applyExecution(root, [createChange({
      path: 'config.yaml',
      kind: 'create',
      ownership: 'merged-keys',
      ownedKeys: ['mcp'],
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.existsSync(path.join(root, 'config.yaml'))).toBe(false);
  });

  it('rejects parent symlinks for non-full ownership changes', () => {
    const root = tempDir();
    const realDirectory = path.join(root, 'real');
    fs.mkdirSync(realDirectory);
    fs.symlinkSync(realDirectory, path.join(root, 'alias'), 'dir');
    const after = JSON.stringify({ hooks: {} });

    const result = applyExecution(root, [createChange({
      path: 'alias/settings.json',
      kind: 'create',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(fs.existsSync(path.join(realDirectory, 'settings.json'))).toBe(false);
  });

  it('fails closed when a merged-key change omits ownedKeys', () => {
    const root = tempDir();
    const filePath = path.join(root, 'settings.json');
    const before = JSON.stringify({ hooks: { a: 1 }, user: 'keep' });
    const after = JSON.stringify({ hooks: { a: 2 }, user: 'keep' });
    fs.writeFileSync(filePath, before);

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'update',
      ownership: 'merged-keys',
      beforeHash: hashArtifactContent(before),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts[0]).toMatchObject({ path: 'settings.json', reason: 'ownership' });
    expect(fs.readFileSync(filePath, 'utf8')).toBe(before);
  });

  it('validates missing ownedKeys before the idempotent shortcut', () => {
    const root = tempDir();
    const filePath = path.join(root, 'settings.json');
    const after = JSON.stringify({ hooks: { a: 2 }, user: 'keep' });
    fs.writeFileSync(filePath, after);

    const result = applyExecution(root, [createChange({
      path: 'settings.json',
      kind: 'update',
      ownership: 'merged-keys',
      beforeHash: hashArtifactContent(JSON.stringify({ hooks: { a: 1 }, user: 'keep' })),
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts[0].reason).toBe('ownership');
  });

  it('validates parent symlinks before the idempotent shortcut', () => {
    const root = tempDir();
    const realDirectory = path.join(root, 'real');
    fs.mkdirSync(realDirectory);
    fs.symlinkSync(realDirectory, path.join(root, 'alias'), 'dir');
    const after = JSON.stringify({ hooks: {} });
    fs.writeFileSync(path.join(realDirectory, 'settings.json'), after);

    const result = applyExecution(root, [createChange({
      path: 'alias/settings.json',
      kind: 'create',
      ownership: 'merged-keys',
      ownedKeys: ['hooks'],
      afterHash: hashArtifactContent(after),
      content: after,
    })]);

    expect(result.status).toBe('blocked-conflict');
    expect(result.conflicts[0].reason).toBe('ownership');
  });

  it('blocks an entire cross-root batch when one ownership boundary fails', () => {
    const firstRoot = tempDir();
    const secondRoot = tempDir();
    const secondPath = path.join(secondRoot, 'settings.json');
    const before = JSON.stringify({ hooks: {}, user: 'keep' });
    const after = JSON.stringify({ hooks: {}, user: 'changed' });
    fs.writeFileSync(secondPath, before);

    const results = applyExecutionBatch([
      { root: firstRoot, changes: [createChange({ path: 'first.md' })] },
      {
        root: secondRoot,
        changes: [createChange({
          path: 'settings.json',
          kind: 'update',
          ownership: 'merged-keys',
          ownedKeys: ['hooks'],
          beforeHash: hashArtifactContent(before),
          afterHash: hashArtifactContent(after),
          content: after,
        })],
      },
    ]);

    expect(results[0].status).toBe('pending');
    expect(results[1].status).toBe('blocked-conflict');
    expect(fs.existsSync(path.join(firstRoot, 'first.md'))).toBe(false);
    expect(fs.readFileSync(secondPath, 'utf8')).toBe(before);
  });
});

describe('applyChangesOrThrow', () => {
  it('writes changes and returns their results', () => {
    const root = tempDir();
    const results = applyChangesOrThrow(root, [createChange()]);
    expect(results).toHaveLength(1);
    expect(fs.readFileSync(path.join(root, 'notes.md'), 'utf8')).toBe('hello');
  });

  it('throws with the conflict detail when blocked by drift', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.md'), 'someone else wrote this');
    expect(() => applyChangesOrThrow(root, [createChange()])).toThrow('notes.md');
  });

  it('deletes a directory containing nested files', () => {
    const root = tempDir();
    const itemDir = path.join(root, 'skills', 'old-name');
    fs.mkdirSync(path.join(itemDir, 'references'), { recursive: true });
    fs.writeFileSync(path.join(itemDir, 'SKILL.md'), 'stale');
    fs.writeFileSync(path.join(itemDir, 'references', 'guide.md'), 'nested');
    applyChangesOrThrow(root, [
      createChange({
        kind: 'delete',
        path: 'skills/old-name',
        beforeHash: null,
        afterHash: null,
        content: undefined,
      }),
    ]);
    expect(fs.existsSync(itemDir)).toBe(false);
  });
});
