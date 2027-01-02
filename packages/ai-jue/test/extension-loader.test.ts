import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  loadCapabilityRegistry,
  loadExtensionAdapterGuarded,
  loadExtensionGuarded,
  resolveExtensionPackage,
} from '../src/extension-loader';

const tempDirs: string[] = [];
const HOST_CORE_VERSION = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'packages', 'ai-jue-core', 'package.json'), 'utf8'),
).version as string;

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-extension-loader-'));
  tempDirs.push(dir);
  return dir;
}

const NEUTRAL_DEFINITION = `
module.exports.default = {
  adapters: [
    {
      id: 'neutral-agent',
      capabilities: {
        rules: 'supported',
        commands: 'supported',
        skills: 'supported',
        agents: 'supported',
        hooks: 'supported',
        mcp: 'unsupported',
      },
      read: async () => ({}),
      write: async () => [],
      confirm: async () => ({ target: 'neutral-agent', status: 'unconfirmed' }),
    },
  ],
};
`;

function writeExtensionPackage(
  root: string,
  options: { entryContent: string; peerDependencies?: Record<string, string> },
): void {
  fs.writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify(
      {
        name: 'jue-extension-neutral',
        version: '1.0.0',
        main: 'index.js',
        peerDependencies: options.peerDependencies ?? { 'ai-jue-core': '^3.0.0' },
      },
      null,
      2,
    ),
  );
  fs.writeFileSync(path.join(root, 'index.js'), options.entryContent);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('loadCapabilityRegistry', () => {
  const entryContent = NEUTRAL_DEFINITION + `
    const definition = module.exports.default;
    definition.adapters.push({ ...definition.adapters[0], id: 'second-agent' });
    definition.capabilities = [{
      type: 'team/badge', version: '1.0.0', schema: { parse: value => value },
      load: async () => 'team', merge: (_, value) => value,
    }];
  `;

  it('registers a shared type once across selections and paths to one installation', () => {
    const root = tempDir();
    const installed = path.join(root, 'node_modules', 'jue-extension-neutral');
    fs.mkdirSync(installed, { recursive: true });
    writeExtensionPackage(installed, { entryContent });
    const registry = loadCapabilityRegistry([
      'jue-extension-neutral#neutral-agent', 'jue-extension-neutral#second-agent', installed,
    ], root);
    expect(registry.identities()).toEqual([
      { type: 'team/badge', version: '1.0.0', owner: 'jue-extension-neutral@1.0.0' },
    ]);
  });

  it.each([
    ['name', undefined, 'invalid-package-name'],
    ['name', ' ', 'invalid-package-name'],
    ['version', undefined, 'invalid-package-version'],
    ['version', '^1.0.0', 'invalid-package-version'],
  ])('rejects invalid package identity %s=%s before any entry executes', (field, value, code) => {
    const first = tempDir();
    const second = tempDir();
    writeExtensionPackage(first, { entryContent: 'throw new Error("entry executed before identity validation");' });
    writeExtensionPackage(second, { entryContent });
    const manifestPath = path.join(second, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest[field] = value;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const resolved = resolveExtensionPackage(second);
    expect(resolved.issues).toEqual([expect.objectContaining({ code })]);
    expect(() => loadCapabilityRegistry([first, second])).toThrow(/Extension package.json must declare/);
  });

  it.each(['outside', 'linked', 'directory'])('rejects an invalid package entry (%s) before any selected entry executes', (kind) => {
    const first = tempDir();
    const root = tempDir();
    const outside = tempDir();
    writeExtensionPackage(first, { entryContent: 'throw new Error("entry executed before entry validation");' });
    writeExtensionPackage(root, { entryContent });
    fs.writeFileSync(path.join(outside, 'entry.js'), entryContent);
    const manifestPath = path.join(root, 'package.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (kind === 'outside') {
      manifest.main = path.relative(root, path.join(outside, 'entry.js'));
    } else if (kind === 'linked') {
      fs.symlinkSync(outside, path.join(root, 'linked'), 'junction');
      manifest.main = 'linked/entry.js';
    } else {
      fs.mkdirSync(path.join(root, 'directory'));
      fs.writeFileSync(path.join(root, 'directory', 'index.js'), entryContent);
      manifest.main = 'directory';
    }
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    expect(resolveExtensionPackage(root).issues).toEqual([expect.objectContaining({ code: 'invalid-entry' })]);
    expect(() => loadCapabilityRegistry([first, root])).toThrow(/Extension entry must be a file inside its declared package/);
  });

  it('resolves a bare npm selection from the installed package instead of a same-named project directory', () => {
    const root = tempDir();
    const name = 'jue-extension-neutral';
    const installed = path.join(root, 'node_modules', name);
    const local = path.join(root, name);
    fs.mkdirSync(installed, { recursive: true });
    fs.mkdirSync(local);
    writeExtensionPackage(installed, { entryContent });
    writeExtensionPackage(local, { entryContent: 'throw new Error("implicit local entry executed");' });
    expect(fs.realpathSync(resolveExtensionPackage(name, root).packageDir)).toBe(fs.realpathSync(installed));
    expect(loadCapabilityRegistry([name], root).identities()).toEqual([
      { type: 'team/badge', version: '1.0.0', owner: 'jue-extension-neutral@1.0.0' },
    ]);
    expect(fs.realpathSync(resolveExtensionPackage('./' + name, root).packageDir)).toBe(fs.realpathSync(local));
  });

  it('rejects a mismatched installed manifest identity before any selected entry executes', () => {
    const root = tempDir();
    const name = '@fixture/selected-provider';
    const installed = path.join(root, 'node_modules', name);
    const first = tempDir();
    fs.mkdirSync(installed, { recursive: true });
    writeExtensionPackage(first, { entryContent: 'throw new Error("entry executed before identity validation");' });
    writeExtensionPackage(installed, { entryContent });
    expect(resolveExtensionPackage(name, root).issues).toEqual([
      expect.objectContaining({ code: 'package-name-mismatch' }),
    ]);
    expect(() => loadCapabilityRegistry([first, name], root)).toThrow(/Extension package name mismatch/);
    expect(resolveExtensionPackage(installed, root).compatible).toBe(true);
  });

  it('rejects conflicting types from distinct copies even at the same name and version', () => {
    const first = tempDir();
    const second = tempDir();
    for (const root of [first, second]) writeExtensionPackage(root, { entryContent });
    expect(() => loadCapabilityRegistry([first, second])).toThrow('registered by both');
  });
});

describe('resolveExtensionPackage', () => {
  it('reports no issues for a well-formed package', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: NEUTRAL_DEFINITION });

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.issues).toEqual([]);
    expect(resolved).toMatchObject({
      name: 'jue-extension-neutral',
      version: '1.0.0',
      peerRange: '^3.0.0',
      hostCoreVersion: HOST_CORE_VERSION,
      compatible: true,
    });
    expect(fs.realpathSync(resolved.entryPath)).toBe(fs.realpathSync(path.join(root, 'index.js')));
  });

  it('resolves an installed package whose exports expose only the public entry', () => {
    const root = tempDir();
    const packageRoot = path.join(root, 'node_modules', 'jue-extension-exported');
    fs.mkdirSync(packageRoot, { recursive: true });
    fs.writeFileSync(
      path.join(packageRoot, 'package.json'),
      JSON.stringify({
        name: 'jue-extension-exported',
        version: '1.0.0',
        main: 'index.js',
        exports: { '.': { require: './index.js', default: './index.js' } },
        peerDependencies: { 'ai-jue-core': '^3.0.0' },
      }),
    );
    fs.writeFileSync(path.join(packageRoot, 'index.js'), NEUTRAL_DEFINITION);

    const resolved = resolveExtensionPackage('jue-extension-exported', root);

    expect(resolved.issues).toEqual([]);
    expect(fs.realpathSync(resolved.packageJsonPath)).toBe(
      fs.realpathSync(path.join(packageRoot, 'package.json')),
    );
    expect(fs.realpathSync(resolved.entryPath)).toBe(
      fs.realpathSync(path.join(packageRoot, 'index.js')),
    );
  });

  it('reports a missing peerDependencies["ai-jue-core"]', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: NEUTRAL_DEFINITION, peerDependencies: {} });

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.issues).toEqual([
      expect.objectContaining({ code: 'missing-peer-dependency' }),
    ]);
  });

  it('rejects an invalid ai-jue-core peer range', () => {
    const root = tempDir();
    writeExtensionPackage(root, {
      entryContent: NEUTRAL_DEFINITION,
      peerDependencies: { 'ai-jue-core': 'not-a-range' },
    });

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.compatible).toBe(false);
    expect(resolved.issues).toEqual([
      expect.objectContaining({ code: 'invalid-peer-range' }),
    ]);
  });

  it('rejects a peer range incompatible with the Host Core before import', () => {
    const root = tempDir();
    const sideEffectPath = path.join(root, 'should-not-exist.txt');
    writeExtensionPackage(root, {
      entryContent: `require('fs').writeFileSync(${JSON.stringify(sideEffectPath)}, 'ran'); ${NEUTRAL_DEFINITION}`,
      peerDependencies: { 'ai-jue-core': '^1.0.0' },
    });

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.compatible).toBe(false);
    expect(resolved.issues[0]).toMatchObject({ code: 'incompatible-peer-dependency' });
    expect(resolved.issues[0].message).toContain('jue-extension-neutral@1.0.0');
    expect(resolved.issues[0].message).toContain(`ai-jue-core@${HOST_CORE_VERSION}`);
    expect(resolved.issues[0].message).toContain('ai-jue-core@^1.0.0');
    expect(fs.existsSync(sideEffectPath)).toBe(false);
  });

  it('reports a missing exports/main entry', () => {
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({
        name: 'jue-extension-neutral',
        version: '1.0.0',
        peerDependencies: { 'ai-jue-core': '^3.0.0' },
      }),
    );

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.issues).toEqual([
      expect.objectContaining({ code: 'missing-entry' }),
    ]);
  });

  it('reports a main entry that does not exist on disk', () => {
    const root = tempDir();
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({
        name: 'jue-extension-neutral',
        version: '1.0.0',
        main: 'missing.js',
        peerDependencies: { 'ai-jue-core': '^3.0.0' },
      }),
    );

    const resolved = resolveExtensionPackage(root, root);

    expect(resolved.issues).toEqual([
      expect.objectContaining({ code: 'missing-entry' }),
    ]);
  });
});

describe('loadExtensionGuarded', () => {
  it('loads a well-formed Extension definition', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: NEUTRAL_DEFINITION });

    const definition = loadExtensionGuarded(path.join(root, 'index.js'));

    expect(definition.adapters).toHaveLength(1);
    expect(definition.adapters[0].id).toBe('neutral-agent');
  });

  it('blocks a filesystem write attempted during import and never creates the file', () => {
    const root = tempDir();
    const sideEffectPath = path.join(root, 'side-effect.txt');
    writeExtensionPackage(root, {
      entryContent: `
const fs = require('fs');
fs.writeFileSync(${JSON.stringify(sideEffectPath)}, 'should not exist');
${NEUTRAL_DEFINITION}
`,
    });

    expect(() => loadExtensionGuarded(path.join(root, 'index.js'))).toThrow(
      'disallowed side effect during import: writeFileSync',
    );
    expect(fs.existsSync(sideEffectPath)).toBe(false);
  });

  it('blocks a child process spawn attempted during import', () => {
    const root = tempDir();
    const markerPath = path.join(root, 'ran.txt');
    writeExtensionPackage(root, {
      entryContent: `
const { execSync } = require('child_process');
execSync('touch ' + ${JSON.stringify(markerPath)});
${NEUTRAL_DEFINITION}
`,
    });

    expect(() => loadExtensionGuarded(path.join(root, 'index.js'))).toThrow(
      'disallowed side effect during import: execSync',
    );
    expect(fs.existsSync(markerPath)).toBe(false);
  });

  it('rejects a malformed default export with a clear error', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: 'module.exports.default = { adapters: [] };' });

    expect(() => loadExtensionGuarded(path.join(root, 'index.js'))).toThrow('non-empty array');
  });

  it('restores fs.writeFileSync after a guarded load, whether it threw or not', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: NEUTRAL_DEFINITION });
    loadExtensionGuarded(path.join(root, 'index.js'));

    const proofPath = path.join(root, 'proof.txt');
    expect(() => fs.writeFileSync(proofPath, 'ok')).not.toThrow();
    expect(fs.readFileSync(proofPath, 'utf8')).toBe('ok');
  });
});

describe('loadExtensionAdapterGuarded', () => {
  it('returns the Adapter from the Extension default export', () => {
    const root = tempDir();
    writeExtensionPackage(root, { entryContent: NEUTRAL_DEFINITION });

    const adapter = loadExtensionAdapterGuarded(path.join(root, 'index.js'));

    expect(adapter.id).toBe('neutral-agent');
  });

  it('rejects a historical module-level write API without an Extension default export', () => {
    const root = tempDir();
    writeExtensionPackage(root, {
      entryContent: 'module.exports.write = async () => [];',
    });

    expect(() => loadExtensionAdapterGuarded(path.join(root, 'index.js'))).toThrow(
      'Extension default export',
    );
  });

  it('requires an explicit Adapter id for a multi-Adapter Extension', () => {
    const root = tempDir();
    writeExtensionPackage(root, {
      entryContent: NEUTRAL_DEFINITION.replace(
        "id: 'neutral-agent',",
        "id: 'neutral-agent',",
      ).replace(
        '  ],\n};',
        `    {
      id: 'second-agent',
      capabilities: {
        rules: 'unsupported', commands: 'unsupported', skills: 'unsupported',
        agents: 'unsupported', hooks: 'unsupported', mcp: 'unsupported',
      },
      read: async () => ({}), write: async () => [],
      confirm: async () => ({ target: 'second-agent', status: 'unconfirmed' }),
    },
  ],
};`,
      ),
    });

    expect(() => loadExtensionAdapterGuarded(path.join(root, 'index.js'))).toThrow(
      'select one with package#adapterId',
    );
  });

  it('selects one Adapter by id from a multi-Adapter Extension', () => {
    const root = tempDir();
    writeExtensionPackage(root, {
      entryContent: NEUTRAL_DEFINITION.replace(
        '  ],\n};',
        `    {
      id: 'second-agent',
      capabilities: {
        rules: 'unsupported', commands: 'unsupported', skills: 'unsupported',
        agents: 'unsupported', hooks: 'unsupported', mcp: 'unsupported',
      },
      read: async () => ({}), write: async () => [],
      confirm: async () => ({ target: 'second-agent', status: 'unconfirmed' }),
    },
  ],
};`,
      ),
    });

    expect(loadExtensionAdapterGuarded(path.join(root, 'index.js'), 'second-agent').id).toBe(
      'second-agent',
    );
  });

  it('reads scope capability only from the Adapter definition', () => {
    const root = tempDir();
    writeExtensionPackage(root, {
      entryContent: `${NEUTRAL_DEFINITION}\nmodule.exports.supportedScopes = ['project', 'user'];`,
    });

    const adapter = loadExtensionAdapterGuarded(path.join(root, 'index.js'));

    expect(adapter.supportedScopes).toBeUndefined();
  });
});
