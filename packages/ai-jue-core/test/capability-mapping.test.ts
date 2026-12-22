import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertCapabilityItemName,
  directoryPerItem,
  flatMarkdownDirectory,
  managedMarkdownFile,
  mergedJsonFile,
  readCapabilities,
  writeCapabilities,
} from '../src/capability-mapping';
import { applyChangesOrThrow } from '../src/core-executor';

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-capability-mapping-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('flatMarkdownDirectory', () => {
  const mapping = flatMarkdownDirectory({
    dirPath: (root) => path.join(root, 'rules'),
    fieldRenames: { globs: 'paths' },
  });

  it('returns undefined for a directory that does not exist', () => {
    expect(mapping.read(tempDir())).toBeUndefined();
  });

  it('reads a flat .md file, applying the field rename', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'rules', 'style.md'),
      '---\ndescription: Neutral rule\npaths:\n  - "src/**/*.ts"\n---\nReturn jue-neutral-rule.',
    );

    expect(mapping.read(root)).toEqual({
      style: {
        description: 'Neutral rule',
        globs: ['src/**/*.ts'],
        content: 'Return jue-neutral-rule.',
        prompt: 'Return jue-neutral-rule.',
      },
    });
  });

  it('parses BOM/CRLF frontmatter and keeps the Adapter body-trim contract', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'rules', 'style.md'),
      '\uFEFF---\r\ndescription: Neutral rule\r\n---\r\n  Return jue-neutral-rule.  \r\n',
    );

    expect(mapping.read(root)).toEqual({
      style: {
        description: 'Neutral rule',
        content: 'Return jue-neutral-rule.',
        prompt: 'Return jue-neutral-rule.',
      },
    });
  });

  it('rejects invalid YAML without echoing frontmatter source values', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    const secret = 'fake-secret-value-test-fixture';
    fs.writeFileSync(
      path.join(root, 'rules', 'broken.md'),
      `---\napiToken: [${secret}\n---\nBody`,
    );

    let message = '';
    try {
      mapping.read(root);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('Invalid YAML frontmatter');
    expect(message).not.toContain(secret);
  });

  it('writes an ArtifactChange per entry with the rename inverted', () => {
    const root = tempDir();
    const changes = mapping.write(
      root,
      { style: { description: 'Neutral rule', globs: ['src/**/*.ts'], content: 'Return jue-neutral-rule.' } },
      'neutral-agent',
    );

    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      target: 'neutral-agent',
      kind: 'create',
      ownership: 'full',
      path: 'rules/style.md',
    });
    expect(changes[0].content).toContain('paths:');
    expect(changes[0].content).toContain('- src/**/*.ts');
    expect(changes[0].content).not.toContain('globs:');
  });

  it('round-trips: write then read produces the original value', () => {
    const root = tempDir();
    const original = { style: { description: 'Neutral rule', globs: ['src/**/*.ts'], content: 'Return jue-neutral-rule.' } };
    const changes = mapping.write(root, original, 'neutral-agent');
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(root, 'rules', 'style.md'), changes[0].content as string);

    expect(mapping.read(root)).toEqual({
      style: { ...original.style, prompt: 'Return jue-neutral-rule.' },
    });
  });

  it('is idempotent: writing unchanged content produces no changes', () => {
    const root = tempDir();
    const value = { style: { description: 'Neutral rule', content: 'Return jue-neutral-rule.' } };
    const first = mapping.write(root, value, 'neutral-agent');
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(root, 'rules', 'style.md'), first[0].content as string);

    expect(mapping.write(root, value, 'neutral-agent')).toEqual([]);
  });

  it.each([
    ['parent traversal with slash', '../commands/evil'],
    ['parent traversal with backslash', '..\\commands\\evil'],
    ['nested forward slash', 'nested/rule'],
    ['nested backslash', 'nested\\rule'],
    ['dot-dot', '..'],
    ['single dot', '.'],
    ['empty string', ''],
    ['null byte', 'bad\0name'],
  ])('rejects non-single-segment name (%s)', (_label, badName) => {
    const root = tempDir();
    expect(() =>
      mapping.write(root, { [badName]: { content: 'Injected.' } }, 'neutral-agent'),
    ).toThrow('single path segment');
  });

  it('allows valid single-segment names containing hyphens, dots, and underscores', () => {
    const root = tempDir();
    const changes = mapping.write(
      root,
      {
        'my-rule.v2': { content: 'Rule body.' },
        'team_style.1': { content: 'Team style.' },
      },
      'neutral-agent',
    );
    expect(changes.map((c) => c.path).sort()).toEqual([
      'rules/my-rule.v2.md',
      'rules/team_style.1.md',
    ]);
  });

  it('deletes renamed or removed entries while preserving unmanaged files', () => {
    const root = tempDir();
    const rulesDir = path.join(root, 'rules');
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(path.join(rulesDir, 'old.md'), 'Old rule.');
    fs.writeFileSync(path.join(rulesDir, 'notes.txt'), 'User notes.');

    const changes = mapping.write(root, { current: { content: 'Current rule.' } }, 'neutral-agent');
    expect(changes.map((change) => `${change.kind}:${change.path}`).sort()).toEqual([
      'create:rules/current.md',
      'delete:rules/old.md',
    ]);
    expect(changes.find((change) => change.kind === 'delete')?.beforeHash).toBeTruthy();

    applyChangesOrThrow(root, changes);
    expect(mapping.read(root)).toEqual({
      current: { content: 'Current rule.', prompt: 'Current rule.' },
    });
    expect(fs.readFileSync(path.join(rulesDir, 'notes.txt'), 'utf8')).toBe('User notes.');
    expect(mapping.write(root, { current: { content: 'Current rule.' } }, 'neutral-agent')).toEqual([]);
  });

  it('deletes every recognized entry for an empty Canonical object', () => {
    const root = tempDir();
    const rulesDir = path.join(root, 'rules');
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(path.join(rulesDir, 'first.md'), 'First.');
    fs.writeFileSync(path.join(rulesDir, 'second.md'), 'Second.');

    const changes = mapping.write(root, {}, 'neutral-agent');
    expect(changes.map((change) => change.path).sort()).toEqual([
      'rules/first.md',
      'rules/second.md',
    ]);
    applyChangesOrThrow(root, changes);
    expect(mapping.read(root)).toBeUndefined();
  });

  it('cleans dotfile-like Markdown entries that are invalid Canonical names', () => {
    const root = tempDir();
    const rulesDir = path.join(root, 'rules');
    fs.mkdirSync(rulesDir, { recursive: true });
    for (const name of ['.md', '..md', '...md']) {
      fs.writeFileSync(path.join(rulesDir, name), 'Orphan.');
    }

    const changes = mapping.write(root, {}, 'neutral-agent');
    expect(changes.map((change) => change.path).sort()).toEqual([
      'rules/.md',
      'rules/..md',
      'rules/...md',
    ].sort());
    applyChangesOrThrow(root, changes);
    expect(mapping.read(root)).toBeUndefined();
  });
});

describe('directoryPerItem', () => {
  const mapping = directoryPerItem({
    dirPath: (root) => path.join(root, 'skills'),
    mainFileName: 'SKILL.md',
    bundleKeys: ['references', 'files'],
  });

  it('reads one directory per item', () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'skills', 'demo'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\n---\nDo the thing.',
    );

    expect(mapping.read(root)).toEqual({
      demo: { name: 'demo', content: 'Do the thing.', prompt: 'Do the thing.' },
    });
  });

  it('rejects a bundle file path that escapes its item directory via traversal', () => {
    const root = tempDir();
    expect(() =>
      mapping.write(
        root,
        { demo: { content: 'Do the thing.', references: { '../../secret.md': 'nope' } } },
        'neutral-agent',
      ),
    ).toThrow('must stay inside');
  });

  it('writes the main file and bundle files as separate changes', () => {
    const root = tempDir();
    const changes = mapping.write(
      root,
      {
        demo: {
          name: 'demo',
          content: 'Do the thing.',
          references: { 'notes.md': 'Neutral reference.' },
          files: { 'search.md': 'Root sidecar.', 'nested/data.bin': { content: 'AP+A', encoding: 'base64' } },
        },
      },
      'neutral-agent',
    );

    const paths = changes.map((c) => c.path).sort();
    expect(paths).toEqual([
      'skills/demo/SKILL.md',
      'skills/demo/nested/data.bin',
      'skills/demo/references/notes.md',
      'skills/demo/search.md',
    ]);
    expect(changes.find((c) => c.path === 'skills/demo/SKILL.md')?.content).not.toContain('references:');
  });

  it('round-trips including bundle files', () => {
    const root = tempDir();
    const original = {
      demo: {
        name: 'demo',
        content: 'Do the thing.',
        references: { 'notes.md': 'Neutral reference.' },
        files: { 'search.md': 'Root sidecar.' },
      },
    };
    const changes = mapping.write(root, original, 'neutral-agent');
    for (const change of changes) {
      const absolute = path.join(root, ...change.path.split('/'));
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      const content = change.content as string | { content: string; encoding: 'utf8' | 'base64' };
      fs.writeFileSync(absolute, typeof content === 'string' ? content : Buffer.from(content.content, content.encoding));
    }

    expect(mapping.read(root)).toEqual({
      demo: {
        name: 'demo',
        content: 'Do the thing.',
        prompt: 'Do the thing.',
        references: { 'notes.md': 'Neutral reference.' },
        files: { 'search.md': 'Root sidecar.' },
      },
    });
  });

  it('does not parse an unrelated skill or rewrite equivalent frontmatter', () => {
    const root = tempDir();
    for (const name of ['review', 'other']) fs.mkdirSync(path.join(root, 'skills', name), { recursive: true });
    fs.writeFileSync(path.join(root, 'skills', 'other', 'SKILL.md'), '---\nbroken: [\n---\n');
    fs.writeFileSync(path.join(root, 'skills', 'review', 'SKILL.md'), '---\ndescription: Check\nname: review\n---\nVerify.\n');
    expect(mapping.write(root, { review: { name: 'review', description: 'Check', content: 'Verify.' } }, 'neutral-agent')).toEqual([]);
  });

  it('preserves undeclared skill directories regardless of their layout', () => {
    const root = tempDir();
    const v1 = mapping.write(root, { 'old-name': { content: 'Do the thing.' } }, 'neutral-agent');
    applyChangesOrThrow(root, v1);
    fs.mkdirSync(path.join(root, 'skills', 'human-made'), { recursive: true });
    fs.writeFileSync(path.join(root, 'skills', 'human-made', 'notes.txt'), 'keep');

    const v2 = mapping.write(root, { 'new-name': { content: 'Do the thing.' } }, 'neutral-agent');
    const deletes = v2.filter((change) => change.kind === 'delete');
    expect(deletes).toEqual([]);
    applyChangesOrThrow(root, v2);

    expect(fs.existsSync(path.join(root, 'skills', 'new-name', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'skills', 'old-name'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'skills', 'human-made', 'notes.txt'))).toBe(true);
  });

  it.each([
    ['parent traversal with slash', '../commands/evil'],
    ['parent traversal with backslash', '..\\commands\\evil'],
    ['nested forward slash', 'nested/skill'],
    ['nested backslash', 'nested\\skill'],
    ['dot-dot', '..'],
    ['single dot', '.'],
    ['empty string', ''],
    ['null byte', 'bad\0name'],
  ])('rejects non-single-segment item name (%s)', (_label, badName) => {
    const root = tempDir();
    expect(() =>
      mapping.write(root, { [badName]: { content: 'Injected.' } }, 'neutral-agent'),
    ).toThrow('single path segment');
  });

  it('allows valid single-segment item names containing hyphens and dots', () => {
    const root = tempDir();
    const changes = mapping.write(
      root,
      { 'my-skill.v2': { name: 'my-skill.v2', content: 'Skill body.' } },
      'neutral-agent',
    );
    expect(changes.map((c) => c.path)).toEqual(['skills/my-skill.v2/SKILL.md']);
  });
});

describe('managedMarkdownFile', () => {
  const mapping = managedMarkdownFile({ filePath: (root) => path.join(root, 'CLAUDE.md') });

  it('returns undefined when the file does not exist', () => {
    expect(mapping.read(tempDir())).toBeUndefined();
  });

  it('writes a fresh managed block when there is no existing file', () => {
    const root = tempDir();
    const changes = mapping.write(root, 'Neutral context.', 'neutral-agent');
    expect(changes).toHaveLength(1);
    expect(changes[0].kind).toBe('create');
    expect(changes[0].content).toBe('<!-- AI-JUE:START -->\nNeutral context.\n<!-- AI-JUE:END -->');
  });

  it('preserves existing user content outside the managed block', () => {
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'CLAUDE.md'),
      'User notes.\n\n<!-- AI-JUE:START -->\nOld.\n<!-- AI-JUE:END -->',
    );

    const changes = mapping.write(root, 'New.', 'neutral-agent');
    expect(changes[0].content).toBe('User notes.\n\n<!-- AI-JUE:START -->\nNew.\n<!-- AI-JUE:END -->');
  });
});

describe('mergedJsonFile', () => {
  it('replaces an owned key while preserving unrelated top-level keys', () => {
    const mapping = mergedJsonFile<Record<string, unknown>>({
      filePath: (root) => path.join(root, 'settings.json'),
      key: 'hooks',
    });
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'settings.json'),
      JSON.stringify({ hooks: { PreToolUse: 'existing' }, unrelated: true }, null, 2),
    );

    expect(mapping.read(root)).toEqual({ PreToolUse: 'existing' });

    const changes = mapping.write(root, { PostToolUse: 'new' }, 'neutral-agent');
    expect(changes).toHaveLength(1);
    expect(changes[0].ownership).toBe('merged-keys');
    const written = JSON.parse(changes[0].content as string);
    expect(written).toEqual({
      hooks: { PostToolUse: 'new' },
      unrelated: true,
    });
  });

  it('removes an owned key when the Canonical value is empty', () => {
    const mapping = mergedJsonFile<Record<string, unknown>>({
      filePath: (root) => path.join(root, 'settings.json'),
      key: 'mcpServers',
      toNative: () => undefined,
    });
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'settings.json'),
      JSON.stringify({ mcpServers: { stale: { command: 'node' } }, unrelated: true }, null, 2),
    );

    const changes = mapping.write(root, {}, 'neutral-agent');
    expect(changes).toHaveLength(1);
    expect(changes[0].ownedKeys).toEqual(['mcpServers']);
    expect(JSON.parse(changes[0].content as string)).toEqual({ unrelated: true });
  });

  it('keeps deep-merge semantics for whole-file mappings', () => {
    const mapping = mergedJsonFile<Record<string, unknown>>({
      filePath: (root) => path.join(root, 'settings.json'),
    });
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'settings.json'),
      JSON.stringify({ nested: { keep: 1, replace: 1 }, unrelated: true }, null, 2),
    );

    const changes = mapping.write(root, { nested: { replace: 2 } }, 'neutral-agent');
    expect(changes[0].ownedKeys).toEqual(['nested']);
    expect(JSON.parse(changes[0].content as string)).toEqual({
      nested: { keep: 1, replace: 2 },
      unrelated: true,
    });
  });

  it('does not emit an empty whole-file merge with no owned keys', () => {
    const mapping = mergedJsonFile<Record<string, unknown>>({
      filePath: (root) => path.join(root, 'settings.json'),
    });
    const root = tempDir();

    expect(mapping.write(root, {}, 'neutral-agent')).toEqual([]);
    expect(fs.existsSync(path.join(root, 'settings.json'))).toBe(false);
  });

  it('applies toCanonical/toNative transforms', () => {
    const mapping = mergedJsonFile<string>({
      filePath: (root) => path.join(root, 'mcp.json'),
      toCanonical: (native) => `canonical:${native.raw}`,
      toNative: (canonical) => ({ raw: canonical.replace('canonical:', '') }),
    });
    const root = tempDir();

    const changes = mapping.write(root, 'canonical:value', 'neutral-agent');
    fs.writeFileSync(path.join(root, 'mcp.json'), changes[0].content as string);

    expect(mapping.read(root)).toBe('canonical:value');
  });

  it('is a no-op when the merged result is unchanged', () => {
    const mapping = mergedJsonFile({ filePath: (root) => path.join(root, 'settings.json'), key: 'hooks' });
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'settings.json'), JSON.stringify({ hooks: { a: 1 } }, null, 2));

    expect(mapping.write(root, { a: 1 }, 'neutral-agent')).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{'],
    ['a JSON array', '[]'],
    ['a JSON scalar', '"text"'],
    ['a JSON null', 'null'],
  ])('refuses to replace an existing target containing %s', (_label, existing) => {
    const mapping = mergedJsonFile({
      filePath: (root) => path.join(root, 'settings.json'),
      key: 'hooks',
    });
    const root = tempDir();
    const target = path.join(root, 'settings.json');
    fs.writeFileSync(target, existing);

    expect(() => mapping.write(root, { a: 1 }, 'neutral-agent')).toThrow();
    expect(fs.readFileSync(target, 'utf8')).toBe(existing);
  });
});

describe('readCapabilities / writeCapabilities', () => {
  it('composes multiple mappings into one object / one change list', () => {
    const mappings = {
      rules: flatMarkdownDirectory({ dirPath: (root) => path.join(root, 'rules') }),
      context: managedMarkdownFile({ filePath: (root) => path.join(root, 'CLAUDE.md') }),
    };
    const root = tempDir();
    fs.mkdirSync(path.join(root, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(root, 'rules', 'style.md'), 'Neutral rule body.');
    fs.writeFileSync(path.join(root, 'CLAUDE.md'), '<!-- AI-JUE:START -->\nNeutral context.\n<!-- AI-JUE:END -->');

    const canonical = readCapabilities(mappings, root);
    expect(Object.keys(canonical).sort()).toEqual(['context', 'rules']);

    const changes = writeCapabilities(
      mappings,
      { rules: { style: { content: 'Updated body.' } } },
      root,
      'neutral-agent',
    );
    expect(changes).toHaveLength(1);
    expect(changes[0].path).toBe('rules/style.md');
  });

  it('enforces single-path-segment item names across rules, commands, agents, and skills', () => {
    const mappings = {
      rules: flatMarkdownDirectory({ dirPath: (root) => path.join(root, 'rules') }),
      commands: flatMarkdownDirectory({ dirPath: (root) => path.join(root, 'commands') }),
      agents: flatMarkdownDirectory({ dirPath: (root) => path.join(root, 'agents') }),
      skills: directoryPerItem({ dirPath: (root) => path.join(root, 'skills'), mainFileName: 'SKILL.md' }),
    };
    const root = tempDir();

    for (const capability of ['rules', 'commands', 'agents', 'skills'] as const) {
      for (const badName of ['../commands/evil', 'sub/item', '..']) {
        expect(() =>
          writeCapabilities(
            mappings,
            { [capability]: { [badName]: { content: 'Body.' } } },
            root,
            'neutral-agent',
          ),
        ).toThrow('single path segment');
      }
    }

    expect(() => assertCapabilityItemName('my-skill.v2')).not.toThrow();
    const validChanges = writeCapabilities(
      mappings,
      {
        rules: { 'my-skill.v2': { content: 'Rule body.' } },
        commands: { 'my-skill.v2': { content: 'Command body.' } },
        agents: { 'my-skill.v2': { content: 'Agent body.' } },
        skills: { 'my-skill.v2': { content: 'Skill body.' } },
      },
      root,
      'neutral-agent',
    );
    expect(validChanges.map((c) => c.path).sort()).toEqual([
      'agents/my-skill.v2.md',
      'commands/my-skill.v2.md',
      'rules/my-skill.v2.md',
      'skills/my-skill.v2/SKILL.md',
    ]);
  });
});
