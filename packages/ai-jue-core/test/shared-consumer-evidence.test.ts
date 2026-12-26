import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sharedFixtureDigest, withoutSharedEntry } from '../src/shared-consumer-evidence';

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

test('detects changes to a fixture without exposing its contents', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-evidence-'));
  try {
    const dir = path.join(root, 'runtime');
    const file = path.join(dir, 'receipt.json');
    fs.mkdirSync(dir);
    fs.writeFileSync(file, 'initial');
    const before = sharedFixtureDigest(root);
    assert.match(before, /^[a-f0-9]{64}$/);
    assert.equal(sharedFixtureDigest(root), before);
    fs.writeFileSync(file, 'modified');
    assert.notEqual(sharedFixtureDigest(root), before);
    fs.writeFileSync(file, 'initial');
    assert.equal(sharedFixtureDigest(root), before);
    const extra = path.join(root, 'extra');
    fs.mkdirSync(extra);
    assert.notEqual(sharedFixtureDigest(root), before);
    fs.rmdirSync(extra);
    assert.equal(sharedFixtureDigest(root), before);
    fs.renameSync(file, path.join(dir, 'different.json'));
    assert.notEqual(sharedFixtureDigest(root), before);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test.skipIf(process.platform === 'win32')('detects permission changes without exposing content', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-mode-'));
  try {
    const dir = path.join(root, 'runtime');
    const file = path.join(dir, 'receipt.json');
    fs.mkdirSync(dir, { mode: 0o700 });
    fs.writeFileSync(file, 'synthetic', { mode: 0o600 });
    const before = sharedFixtureDigest(root);
    fs.chmodSync(file, 0o644);
    assert.notEqual(sharedFixtureDigest(root), before);
    fs.chmodSync(file, 0o600);
    assert.equal(sharedFixtureDigest(root), before);
    fs.chmodSync(dir, 0o755);
    assert.notEqual(sharedFixtureDigest(root), before);
    fs.chmodSync(dir, 0o700);
    assert.equal(sharedFixtureDigest(root), before);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
