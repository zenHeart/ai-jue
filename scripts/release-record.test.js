const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseReleaseItems,
  parseReleaseDate,
  createReleaseRecord,
  mergeReleaseRecord,
} = require('./release-record');

const note = `# Release 2027-01-02\n\n- ai-jue-core@v3.2.8\n- @scope/adapter@v3.2.8\n`;

test('parses package names and versions from a release note', () => {
  assert.deepEqual(parseReleaseItems(note), [
    { name: 'ai-jue-core', version: '3.2.8' },
    { name: '@scope/adapter', version: '3.2.8' },
  ]);
});

test('uses the release date from the note', () => {
  assert.equal(parseReleaseDate(note), '2027-01-02T00:00:00.000Z');
});

test('marks npm and site state independently while GitHub Release stays optional', () => {
  const record = createReleaseRecord({
    noteContent: note,
    items: parseReleaseItems(note),
    env: {
      REGISTRY_VERIFIED: 'true',
      SOURCE_COMMIT: 'abc1234',
      RELEASE_WORKFLOW_URL: 'https://github.com/example/run/1',
    },
    now: new Date('2027-01-02T04:00:00.000Z'),
  });

  assert.equal(record.status, 'published');
  assert.equal(record.channels.npm.status, 'published');
  assert.equal(record.channels.site.status, 'recorded');
  assert.equal(record.channels.githubRelease.required, false);
  assert.equal(record.sourceCommit, 'abc1234');
});

test('marks a record partial when Registry verification did not complete', () => {
  const record = createReleaseRecord({
    noteContent: note,
    items: [{ name: 'ai-jue-core', version: '3.2.8' }],
    env: { REGISTRY_VERIFIED: 'false' },
  });
  assert.equal(record.status, 'partial');
  assert.equal(record.channels.npm.status, 'unverified');
});

test('upserts one record per version and keeps newest release first', () => {
  const old = { version: '3.2.8', releaseDate: '2026-12-27T00:00:00.000Z' };
  const replacement = { version: '3.2.8', releaseDate: '2027-01-02T00:00:00.000Z' };
  const newer = { version: '3.2.9', releaseDate: '2027-01-03T00:00:00.000Z' };
  assert.deepEqual(mergeReleaseRecord([old, newer], replacement), [newer, replacement]);
});

test('keeps a verified record idempotent when the same source is recorded again', () => {
  const existing = {
    version: '3.2.8',
    releaseDate: '2026-12-27T00:00:00.000Z',
    sourceCommit: 'abc1234',
    recordedAt: '2027-01-02T00:00:00.000Z',
    verification: { workflowUrl: 'https://github.com/example/run/1', ciRun: 'https://github.com/example/run/1' },
  };
  const next = {
    version: '3.2.8',
    releaseDate: '2026-12-27T00:00:00.000Z',
    sourceCommit: 'abc1234',
    recordedAt: '2027-01-02T01:00:00.000Z',
    verification: { workflowUrl: 'https://github.com/example/run/2', ciRun: 'https://github.com/example/run/2' },
  };
  const result = mergeReleaseRecord([existing], next);
  assert.equal(result[0].recordedAt, existing.recordedAt);
  assert.equal(result[0].verification.workflowUrl, existing.verification.workflowUrl);
});
