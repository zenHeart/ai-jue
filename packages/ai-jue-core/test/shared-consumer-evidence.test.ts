import { test } from 'vitest';
import assert from 'node:assert/strict';
import { withoutSharedEntry } from '../src/shared-consumer-evidence';

const keys = ['config', 'servers'];
const input = {
  config: {
    servers: {
      'team.v1': { command: 'node', args: ['original'] },
      'team.v2': { command: 'node', args: ['neighbor'], enabled: true },
    },
    other: 1,
  },
  unrelated: true,
};
const snapshot = (value: typeof input) => withoutSharedEntry(JSON.stringify(value), keys, 'team.v1');

test('allows a change to the selected entry only', () => {
  const changed = structuredClone(input);
  changed.config.servers['team.v1'].args = ['updated'];
  assert.deepEqual(snapshot(changed), snapshot(input));
});

test('detects a neighbor mutation even when its marker survives', () => {
  const changed = structuredClone(input);
  changed.config.servers['team.v2'].enabled = false;
  assert.notDeepEqual(snapshot(changed), snapshot(input));
});

test('detects unrelated field changes', () => {
  const changed = structuredClone(input);
  changed.config.other = 2;
  assert.notDeepEqual(snapshot(changed), snapshot(input));
});

test('rejects missing selected entry or malformed container', () => {
  const changed = structuredClone(input);
  const missing = JSON.parse(JSON.stringify(changed));
  delete missing.config.servers['team.v1'];
  assert.throws(() => snapshot(missing), /Missing selected entry/);
  assert.throws(() => withoutSharedEntry('{"config":[]}', keys, 'team.v1'), /Expected a JSON object/);
});
