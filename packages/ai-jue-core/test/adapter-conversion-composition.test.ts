import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bindAdapterConversions } from '../src/adapter-conversion';
import { CapabilityRegistry } from '../src/capability-registry';
import { hashArtifactContent, type ArtifactChange } from '../src/artifact-change';
import { composeContributedArtifactChanges } from '../src/artifact-ownership';
import { applyExecutionBatch, checkExecution } from '../src/core-executor';
import type { Adapter, AdapterConversion } from '../src/extension-host';

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(root => fs.rmSync(root, { recursive: true, force: true })));

function fixture(overlap = false, existing = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-compose-'));
  roots.push(root);
  const file = path.join(root, 'settings.json');
  if (existing) fs.writeFileSync(file, '{"user":"keep","first":"old"}');
  const context = { artifactRoot: root, scope: 'project', artifactKind: 'project' } as const;
  const target = { name: 'jue-neutral', version: '1.0.0' };
  const adapter: Adapter = {
    id: 'neutral-agent',
    capabilities: { rules: 'supported', commands: 'supported', skills: 'supported', agents: 'supported', hooks: 'supported', mcp: 'supported' },
    read: async () => ({}), write: async () => [],
    confirm: async () => ({ target: 'neutral-agent', status: 'unconfirmed' }),
  };
  const types = ['first', 'second'] as const;
  const registry = new CapabilityRegistry(types.map(name => ({
    owner: name, registration: { type: ('neutral/' + name) as AdapterConversion['type'], version: '1.0.0',
      schema: { parse: value => value }, load: async () => name, merge: (_, value) => value },
  })));
  const entries = types.map(name => {
    const key = overlap ? 'first' : name;
    const conversion: AdapterConversion = {
      type: ('neutral/' + name) as AdapterConversion['type'], capabilityVersion: '1.0.0', adapterPackage: target.name,
      adapterVersion: target.version, adapterId: adapter.id, scope: 'project', artifactKind: 'project',
      read: async () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8'))[key] : undefined,
      write: async value => {
        const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        const original = before === null ? {} : JSON.parse(before);
        if (original[key] === value) return [];
        const content = JSON.stringify({ ...original, [key]: value }, null, 2);
        const change: ArtifactChange = { target: adapter.id, scope: 'project', path: 'settings.json',
          kind: before === null ? 'create' : 'update', beforeHash: before === null ? null : hashArtifactContent(before),
          afterHash: hashArtifactContent(content), content, ownership: 'merged-keys', ownedKeys: [key],
          risk: 'low', requiresApproval: false, atomicState: 'planned' };
        return [change];
      },
    };
    return { owner: name, conversion };
  });
  const bound = bindAdapterConversions(adapter, target, context, entries, registry);
  const doc = { extensions: { neutral: { first: 'one', second: 'two' } } };
  return { root, file, context, bound, doc };
}

describe('shared JSON Artifact from independent conversions', () => {
  it.each([true, false])('composes disjoint keys, previews without writing, and converges (existing=%s)', async existing => {
    const { root, file, context, bound, doc } = fixture(false, existing);
    const changes = await bound.write(doc, context);
    expect(changes).toHaveLength(1);
    expect(changes[0].ownedKeys).toEqual(['first', 'second']);
    expect(checkExecution(root, changes).status).toBe('pending');
    expect(fs.existsSync(file)).toBe(existing);
    if (existing) expect(fs.readFileSync(file, 'utf8')).toBe('{"user":"keep","first":"old"}');
    const result = await applyExecutionBatch([{ root, changes }], async () => {
      expect(await bound.read(context)).toEqual(doc);
    });
    expect(result[0].status).toBe('applied');
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ ...(existing ? { user: 'keep' } : {}), first: 'one', second: 'two' });
    expect(await bound.write(doc, context)).toEqual([]);
  });
  it('rejects overlapping ownership before writing', async () => {
    const { file, context, bound, doc } = fixture(true);
    await expect(bound.write(doc, context)).rejects.toThrow(/conflict/i);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"user":"keep","first":"old"}');
  });
  it('rolls back the composed write if semantic verification fails', async () => {
    const { root, file, context, bound, doc } = fixture();
    const changes = await bound.write(doc, context);
    const result = await applyExecutionBatch([{ root, changes }], async () => { throw new Error('verification failed'); });
    expect(result[0].status).toBe('rolled-back');
    expect(fs.readFileSync(file, 'utf8')).toBe('{"user":"keep","first":"old"}');
  });
});


describe('shared JSON plan ownership contract', () => {
  function plans() {
    const { root, file } = fixture();
    const beforeHash = hashArtifactContent(fs.readFileSync(file));
    const change = (key: string, value: Record<string, unknown>): ArtifactChange => {
      const content = JSON.stringify(value);
      return { target: 'neutral-agent', scope: 'project', path: 'settings.json',
        kind: 'update', ownership: 'merged-keys', ownedKeys: [key], beforeHash,
        afterHash: hashArtifactContent(content), content, risk: 'low',
        requiresApproval: false, atomicState: 'planned' };
    };
    return { root, file, a: change('first', { user: 'keep' }),
      b: change('second', { user: 'keep', first: 'old', second: 'two' }),
      change };
  }
  it('combines base and contribution, removes only an owned key, preserves approval and risk', () => {
    const { root, file, a, b } = plans();
    const elevated = { ...b, risk: 'high' as const, requiresApproval: true };
    const result = composeContributedArtifactChanges(root, [a], [elevated]);
    expect(result).toEqual(composeContributedArtifactChanges(root, [elevated], [a]));
    expect(JSON.parse(result[0].content as string)).toEqual({ user: 'keep', second: 'two' });
    expect(result[0]).toMatchObject({ risk: 'high', requiresApproval: true, ownedKeys: ['first', 'second'] });
    expect(checkExecution(root, result).status).toBe('blocked-unauthorized');
    expect(fs.readFileSync(file, 'utf8')).toBe('{"user":"keep","first":"old"}');
  });
  it('rejects an unowned change even when another plan owns that key', () => {
    const { root, a, change } = plans();
    const b = change('second', { user: 'keep', first: 'changed', second: 'two' });
    expect(() => composeContributedArtifactChanges(root, [a], [b])).toThrow(/conflict/i);
  });
  it('rejects stale baselines without changing the file', () => {
    const { root, file, a, b } = plans();
    fs.writeFileSync(file, '{"user":"newer","first":"old"}');
    expect(() => composeContributedArtifactChanges(root, [a], [b])).toThrow(/conflict/i);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"user":"newer","first":"old"}');
  });
});
