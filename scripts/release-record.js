const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RELEASE_NOTE_PATH = path.join(ROOT, 'release-note.md');
const RELEASES_PATH = path.join(ROOT, 'packages/docs/releases/releases.json');

function parseReleaseItems(content) {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim())
    .map((raw) => {
      const at = raw.lastIndexOf('@');
      if (at <= 0) return null;
      const name = raw.slice(0, at).trim();
      const version = raw.slice(at + 1).replace(/^v/, '').trim();
      return name && version ? { name, version } : null;
    })
    .filter(Boolean);
}

function parseReleaseDate(content, fallback = new Date()) {
  const match = content.match(/^#\s+Release\s+(\d{4}-\d{2}-\d{2})/m);
  if (match) return `${match[1]}T00:00:00.000Z`;
  return new Date(fallback).toISOString();
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return fallback;
  const parsed = JSON.parse(raw);
  return parsed;
}

function readReleaseItems({ noteContent, env = process.env } = {}) {
  if (env.RELEASE_ITEMS) {
    const items = JSON.parse(env.RELEASE_ITEMS);
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('RELEASE_ITEMS must contain at least one package.');
    }
    return items.map(({ name, version }) => ({ name, version }));
  }
  const items = parseReleaseItems(noteContent);
  if (!items.length) throw new Error('release-note.md contains no publish items.');
  return items;
}

function validateItems(items) {
  const versions = new Set(items.map((item) => item.version));
  if (versions.size !== 1) {
    throw new Error(`A release record must contain one version, got ${[...versions].join(', ')}`);
  }
  const names = new Set();
  for (const item of items) {
    if (!item.name || !item.version) throw new Error('Every release item needs a name and version.');
    if (names.has(item.name)) throw new Error(`Duplicate release package: ${item.name}`);
    names.add(item.name);
  }
}

function createReleaseRecord({ noteContent, items, env = process.env, now = new Date() }) {
  validateItems(items);
  const version = items[0].version;
  const registryVerified = String(env.REGISTRY_VERIFIED ?? 'true').toLowerCase() === 'true';
  const status = registryVerified ? 'published' : 'partial';
  const sourceCommit = env.SOURCE_COMMIT || env.GITHUB_SHA || 'unknown';
  const releaseDate = env.RELEASE_DATE || parseReleaseDate(noteContent, now);
  const workflowUrl = env.RELEASE_WORKFLOW_URL ||
    (env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : null);

  return {
    schemaVersion: 1,
    version,
    status,
    releaseDate,
    recordedAt: now.toISOString(),
    sourceCommit,
    summary: env.RELEASE_SUMMARY || `Published ${items.length} npm package${items.length === 1 ? '' : 's'} at ${version}.`,
    packages: items.map(({ name, version: itemVersion }) => ({
      name,
      version: itemVersion,
      npmUrl: `https://www.npmjs.com/package/${name}`,
      npmVersionUrl: `https://www.npmjs.com/package/${name}/v/${itemVersion}`,
    })),
    channels: {
      npm: {
        status: registryVerified ? 'published' : 'unverified',
        verified: registryVerified,
      },
      site: {
        status: 'recorded',
        verified: true,
      },
      githubRelease: {
        status: 'optional',
        required: false,
      },
    },
    verification: {
      registryVerified,
      workflowUrl,
      ciRun: env.CI_RUN_URL || workflowUrl,
      testSummary: env.TEST_SUMMARY || null,
    },
    releaseNote: noteContent.trim(),
  };
}

function mergeReleaseRecord(history, record) {
  if (!Array.isArray(history)) throw new Error('Release history must be an array.');
  const existing = history.find((entry) => entry.version === record.version);
  const stableRecord = existing && record.sourceCommit && existing.sourceCommit === record.sourceCommit
    ? {
      ...record,
      recordedAt: existing.recordedAt,
      verification: {
        ...record.verification,
        workflowUrl: existing.verification?.workflowUrl || record.verification?.workflowUrl || null,
        ciRun: existing.verification?.ciRun || record.verification?.ciRun || null,
      },
    }
    : record;
  const next = history.filter((entry) => entry.version !== record.version);
  next.push(stableRecord);
  return next.sort((a, b) => String(b.releaseDate).localeCompare(String(a.releaseDate)));
}

function writeReleaseRecord({ historyPath = RELEASES_PATH, notePath = RELEASE_NOTE_PATH, env = process.env, now = new Date() } = {}) {
  const noteContent = fs.readFileSync(notePath, 'utf8');
  const items = readReleaseItems({ noteContent, env });
  const record = createReleaseRecord({ noteContent, items, env, now });
  const history = readJson(historyPath, []);
  const next = mergeReleaseRecord(history, record);
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(historyPath, `${JSON.stringify(next, null, 2)}\n`);
  return record;
}

if (require.main === module) {
  try {
    const args = new Set(process.argv.slice(2));
    const notePath = process.argv.find((arg) => arg.endsWith('.md')) || RELEASE_NOTE_PATH;
    const historyPath = process.env.RELEASE_HISTORY_PATH || RELEASES_PATH;
    const noteContent = fs.readFileSync(notePath, 'utf8');
    const items = readReleaseItems({ noteContent });
    const record = createReleaseRecord({ noteContent, items });
    if (args.has('--write')) {
      const history = readJson(historyPath, []);
      fs.mkdirSync(path.dirname(historyPath), { recursive: true });
      fs.writeFileSync(historyPath, `${JSON.stringify(mergeReleaseRecord(history, record), null, 2)}\n`);
    }
    process.stdout.write(`${JSON.stringify(record, null, 2)}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  parseReleaseItems,
  parseReleaseDate,
  readReleaseItems,
  validateItems,
  createReleaseRecord,
  mergeReleaseRecord,
  writeReleaseRecord,
};
