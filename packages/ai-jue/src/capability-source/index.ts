import { assertFrozenFile, lockedPackages } from '../frozen';
import { ensureUserRuntime } from '../ownership';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawnSync, SpawnSyncReturns } from 'child_process';
import {
  assertCapabilityRef,
  assertNoLiteralCredentials,
  assertNoSymlinks,
  CapabilityRef,
  isBuiltinCapabilityType,
  isExtensionCapabilityType,
  McpServerSchema,
  PathSafetyError,
  resolvePathWithinRoot,
  type BuiltinCapabilityType,
} from 'ai-jue-core';
import { MergedConfig } from '../config';
import { mergeConfigWithLayeredContext } from '../merge';
import { readPackageManifest, resolvePackageJsonPath } from '../package-resolver';
import {
  loadAgentFromDir,
  loadCommandFromDir,
  loadHookFromDir,
  loadRuleFromDir,
  loadSkillFromDir,
} from './builtin-loaders';
import type {
  CapabilitySourceOptions,
  LoadedCapabilities,
} from './contracts';

export * from './contracts';

const SAFE_ARCHIVE_ENTRY = /^(?!\/)(?!.*\\)(?!.*(?:^|\/)\.\.(?:\/|$)).+$/;
const DEFAULT_FETCH_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;

const SRI_ALGORITHMS = {
  sha256: { bytes: 32, rank: 1 },
  sha384: { bytes: 48, rank: 2 },
  sha512: { bytes: 64, rank: 3 },
} as const;
type SriAlgorithm = keyof typeof SRI_ALGORITHMS;

interface ParsedSriToken {
  algorithm: SriAlgorithm;
  digest: Buffer;
}

/**
 * Parses an SRI integrity string (e.g. `sha256-<base64>`). Rejects malformed
 * syntax, unknown/weak hash algorithms, and truncated base64 digests upfront
 * so invalid declarations fail before network or cache reuse.
 */
function parseIntegrity(name: string, integrity: unknown): ParsedSriToken[] {
  if (typeof integrity !== 'string' || integrity.trim().length === 0) {
    throw new Error(
      `Capability "${name}" integrity must be a non-empty SRI string (e.g. sha256-<base64>)`,
    );
  }
  const tokens = integrity.trim().split(/\s+/);
  const parsed: ParsedSriToken[] = [];
  for (const token of tokens) {
    const match = token.match(/^(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})$/);
    if (!match) {
      throw new Error(
        `Capability "${name}" has an invalid or unsupported integrity value`,
      );
    }
    const algorithm = match[1] as SriAlgorithm;
    const encoded = match[2];
    const digest = Buffer.from(encoded, 'base64');
    const expectedBytes = SRI_ALGORITHMS[algorithm].bytes;
    const normalizedEncoded = encoded.replace(/=+$/, '');
    const normalizedDecoded = digest.toString('base64').replace(/=+$/, '');
    if (digest.length !== expectedBytes || normalizedDecoded !== normalizedEncoded) {
      throw new Error(
        `Capability "${name}" has an invalid or unsupported integrity value`,
      );
    }
    parsed.push({ algorithm, digest });
  }
  return parsed;
}

/**
 * Verifies archive bytes against a declared SRI integrity string using
 * constant-time digest comparison on the strongest declared algorithm.
 */
function assertIntegrity(name: string, integrity: unknown, bytes: Buffer): void {
  const tokens = parseIntegrity(name, integrity);
  const maxRank = Math.max(...tokens.map((t) => SRI_ALGORITHMS[t.algorithm].rank));
  const strongest = tokens.filter((t) => SRI_ALGORITHMS[t.algorithm].rank === maxRank);
  const algorithm = strongest[0].algorithm;
  const actual = crypto.createHash(algorithm).update(bytes).digest();
  const matched = strongest.some(
    (token) =>
      token.digest.length === actual.length && crypto.timingSafeEqual(actual, token.digest),
  );
  if (!matched) {
    throw new Error(
      `Capability "${name}" failed integrity verification (expected ${String(integrity).trim()})`,
    );
  }
}

function writeCachedArchive(targetPath: string, bytes: Buffer): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(tmpPath, bytes);
    fs.renameSync(tmpPath, targetPath);
  } catch (error) {
    fs.rmSync(tmpPath, { force: true });
    throw error;
  }
}

function findCachedArchive(ref: CapabilityRef, destination: string): string | null {
  const candidates = ref.source.startsWith('github:')
    ? [path.join(destination, 'source.tgz'), `${destination}.tgz`]
    : [`${destination}.tgz`, path.join(destination, 'source.tgz')];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Verifies the cached archive bytes on a cache hit whenever `ref.integrity`
 * is declared, preventing stale or tampered cache entries from bypassing SRI.
 */
function verifyCachedArchiveIntegrity(
  name: string,
  ref: CapabilityRef,
  destination: string,
  frozen?: boolean,
): void {
  if (ref.integrity === undefined) return;
  const archivePath = findCachedArchive(ref, destination);
  if (!archivePath) {
    throw new Error(
      `Capability "${name}" cached archive is missing; cannot verify integrity`,
    );
  }
  const bytes = fs.readFileSync(archivePath);
  assertIntegrity(name, ref.integrity, bytes);
  if (!frozen) return;

  // The archive digest authenticates the downloaded bytes, not a mutable extraction.
  const unpacked = ref.source.startsWith('github:') ? path.join(destination, 'unpacked') : destination;
  const expected = new Map<string, Buffer>();
  for (const entry of listTarEntries(bytes)) {
    if (entry.typeflag === '5') continue;
    if (entry.typeflag !== '0') throw new Error('Unexpected unpacked entry for ' + name);
    expected.set(safeChild(unpacked, entry.name), entry.data);
  }
  function verify(dir: string): void {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) verify(file);
      else if (item.isFile() && expected.get(file)?.equals(fs.readFileSync(file))) expected.delete(file);
      else throw new Error('Unexpected unpacked content for ' + name);
    }
  }
  verify(fs.realpathSync(unpacked));
  if (expected.size) throw new Error('Incomplete unpacked content for ' + name);
}

function resolvePositiveLimit(
  value: number | undefined,
  fallback: number,
  label: string,
): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number`);
  }
  return value;
}

function isAbortOrTimeoutError(error: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (error && typeof error === 'object' && 'name' in error) {
    const errName = String((error as { name?: unknown }).name);
    return errName === 'TimeoutError' || errName === 'AbortError';
  }
  return false;
}

function awaitWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  timeoutMs: number,
  onAbortCleanup?: () => void,
): Promise<T> {
  if (signal.aborted) {
    onAbortCleanup?.();
    return Promise.reject(
      new Error(`Timed out fetching github: Capability archive after ${timeoutMs}ms`),
    );
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      onAbortCleanup?.();
      reject(new Error(`Timed out fetching github: Capability archive after ${timeoutMs}ms`));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        if (isAbortOrTimeoutError(error, signal)) {
          reject(
            new Error(`Timed out fetching github: Capability archive after ${timeoutMs}ms`),
          );
        } else {
          reject(error);
        }
      },
    );
  });
}

/**
 * Reads a remote archive response body while enforcing both a byte cap
 * (checking Content-Length upfront and streaming chunks) and an abort signal,
 * so oversized or stalled responses fail before exhausting memory.
 */
async function readResponseWithinLimit(
  response: Response,
  maxBytes: number,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Buffer> {
  const contentLengthHeader = response.headers?.get?.('content-length');
  if (contentLengthHeader !== null && contentLengthHeader !== undefined) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body?.cancel?.().catch(() => {});
      throw new Error(
        `github: Capability archive exceeds maximum allowed size of ${maxBytes} bytes`,
      );
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await awaitWithAbort(
          reader.read(),
          signal,
          timeoutMs,
          () => {
            void reader.cancel().catch(() => {});
          },
        );
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(
            `github: Capability archive exceeds maximum allowed size of ${maxBytes} bytes`,
          );
        }
        chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      }
      return Buffer.concat(chunks, total);
    } finally {
      reader.releaseLock();
    }
  }

  const raw = await awaitWithAbort(response.arrayBuffer(), signal, timeoutMs);
  const archive = Buffer.from(raw);
  if (archive.byteLength > maxBytes) {
    throw new Error(
      `github: Capability archive exceeds maximum allowed size of ${maxBytes} bytes`,
    );
  }
  return archive;
}

function sha256(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sourceType(source: string): string {
  return source.slice(0, source.indexOf(':'));
}

export function capabilityCacheDestination(
  ref: Pick<CapabilityRef, 'source' | 'ref' | 'path'>,
  cacheRoot: string,
): string {
  return path.join(
    cacheRoot,
    sourceType(ref.source),
    sha256(`${ref.source}\0${ref.ref || ''}\0${ref.path || ''}`),
  );
}

function extractedRoot(destination: string): string {
  const entries = fs
    .readdirSync(destination, { withFileTypes: true })
    .filter((entry) => entry.name !== 'source.tgz');
  return entries.length === 1 && entries[0].isDirectory()
    ? path.join(destination, entries[0].name)
    : destination;
}

function isPopulated(destination: string): boolean {
  return fs.existsSync(destination) && fs.readdirSync(destination).length > 0;
}

function safeChild(baseDir: string, relativePath: string): string {
  try {
    return resolvePathWithinRoot(baseDir, relativePath, { allowRoot: true, rejectSymlinks: true });
  } catch (error) {
    if (error instanceof PathSafetyError) {
      if (error.code === 'dangling-symlink') {
        throw new Error(`Capability path traverses a dangling symlink: ${relativePath}`);
      }
      if (error.code === 'symlink') {
        throw new Error(`Capability path must not contain symlinks: ${relativePath}`);
      }
      if (error.code === 'symlink-escape') {
        throw new Error(`Capability path must stay inside its source through a symlink: ${relativePath}`);
      }
      throw new Error(`Capability path must stay inside its source: ${relativePath}`);
    }
    throw error;
  }
}

function runTar(args: string[], cwd?: string): string {
  const result = spawnSync('tar', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0) {
    throw new Error(`Unable to read Capability archive: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

const DEFAULT_MAX_UNCOMPRESSED_ARCHIVE_BYTES = 256 * 1024 * 1024;

interface TarHeaderEntry {
  name: string;
  typeflag: string;
  data: Buffer;
}

function parsePaxRecords(data: Buffer): Record<string, string> {
  const records: Record<string, string> = {};
  let pos = 0;
  while (pos < data.length) {
    const spaceIdx = data.indexOf(0x20, pos);
    if (spaceIdx === -1) break;
    const len = Number.parseInt(data.subarray(pos, spaceIdx).toString('ascii'), 10);
    if (!Number.isSafeInteger(len) || len <= 0 || pos + len > data.length) break;
    const record = data.subarray(spaceIdx + 1, pos + len).toString('utf8');
    const trimmed = record.endsWith('\n') ? record.slice(0, -1) : record;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      records[trimmed.slice(0, eqIdx)] = trimmed.slice(eqIdx + 1);
    }
    pos += len;
  }
  return records;
}

function parseTarSize(header: Buffer): number {
  if ((header[124] & 0x80) !== 0) {
    let size = header[124] & 0x7f;
    for (let i = 125; i < 136; i++) {
      size = size * 256 + header[i];
    }
    return size;
  }
  const raw = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
  return raw ? Number.parseInt(raw, 8) : 0;
}

/**
 * Inspects raw `.tgz` headers directly in UTF-8 without going through locale-
 * dependent `tar -t` quoting. Under POSIX/C locales GNU tar octal-escapes
 * valid UTF-8 filenames (inserting `\350...` backslashes), which would either
 * break legitimate UTF-8 Skills or obscure literal backslash path traversal.
 */
function listTarEntries(archive: Buffer): TarHeaderEntry[] {
  let tar: Buffer;
  try {
    tar = zlib.gunzipSync(archive, {
      maxOutputLength: DEFAULT_MAX_UNCOMPRESSED_ARCHIVE_BYTES,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to read Capability archive: ${detail}`);
  }

  const entries: TarHeaderEntry[] = [];
  let offset = 0;
  let nextLongName: string | null = null;
  let nextPax: Record<string, string> = {};

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;

    const typeflag = header[156] === 0 ? '0' : String.fromCharCode(header[156]);
    const paxSize = nextPax.size !== undefined ? Number(nextPax.size) : undefined;
    const size =
      typeflag !== 'x' && typeflag !== 'g' && paxSize !== undefined && Number.isSafeInteger(paxSize)
        ? paxSize
        : parseTarSize(header);
    if (!Number.isSafeInteger(size) || size < 0 || offset + 512 + size > tar.length) {
      throw new Error('Unable to read Capability archive: invalid tar header size');
    }

    const data = tar.subarray(offset + 512, offset + 512 + size);
    const dataBlocks = Math.ceil(size / 512) * 512;
    offset += 512 + dataBlocks;

    if (typeflag === 'L') {
      nextLongName = data.toString('utf8').replace(/\0+$/, '');
      continue;
    }
    if (typeflag === 'K') {
      continue;
    }
    if (typeflag === 'x') {
      nextPax = { ...nextPax, ...parsePaxRecords(data) };
      continue;
    }
    if (typeflag === 'g') {
      continue;
    }

    const rawName = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const magic = header.subarray(257, 262).toString('ascii');
    const prefix =
      magic === 'ustar'
        ? header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '')
        : '';
    const defaultName = prefix ? `${prefix}/${rawName}` : rawName;
    const name = nextPax.path ?? nextLongName ?? defaultName;
    nextLongName = null;
    nextPax = {};
    entries.push({ name, typeflag, data });
  }

  return entries;
}

function extractArchive(archivePath: string, destination: string): string {
  const tarEntries = listTarEntries(fs.readFileSync(archivePath));
  if (
    tarEntries.length === 0 ||
    tarEntries.some((entry) => !SAFE_ARCHIVE_ENTRY.test(entry.name))
  ) {
    throw new Error('Capability archive contains an invalid or unsafe path');
  }
  if (tarEntries.some((entry) => entry.typeflag === '1' || entry.typeflag === '2')) {
    throw new Error('Capability archive must not contain symbolic or hard links');
  }
  if (
    tarEntries.some(
      (entry) => entry.typeflag === '3' || entry.typeflag === '4' || entry.typeflag === '6',
    )
  ) {
    throw new Error('Capability archive must not contain device or FIFO entries');
  }
  const verboseEntries = runTar(['-tvzf', archivePath]).split('\n').filter(Boolean);
  if (verboseEntries.some((entry) => /^[lh]/.test(entry))) {
    throw new Error('Capability archive must not contain symbolic or hard links');
  }
  if (verboseEntries.some((entry) => /^[cbp]/.test(entry))) {
    throw new Error('Capability archive must not contain device or FIFO entries');
  }
  // Extract into a sibling temp directory and only rename it into place once
  // extraction fully succeeds. If the process dies mid-extraction (Ctrl-C, CI
  // timeout, OOM), `destination` itself is never created/touched, so a later
  // run's cache-hit check correctly treats it as missing instead of silently
  // trusting a truncated result forever.
  const tmpDestination = `${destination}.tmp-${process.pid}-${Date.now()}`;
  fs.mkdirSync(tmpDestination, { recursive: true });
  try {
    runTar(['-xzf', archivePath, '-C', tmpDestination]);
  } catch (error) {
    fs.rmSync(tmpDestination, { recursive: true, force: true });
    throw error;
  }
  fs.rmSync(destination, { recursive: true, force: true });
  fs.renameSync(tmpDestination, destination);
  return extractedRoot(destination);
}

function resolveFile(ref: CapabilityRef, baseDir: string): string {
  const locator = ref.source.slice('file:'.length);
  if (!locator) throw new Error('file: Capability source must include a path');
  const resolved = path.resolve(baseDir, locator);
  if (!fs.existsSync(resolved)) {
    throw new Error('file: Capability source does not exist');
  }
  return resolved;
}

function resolveLocalNpmArchive(
  name: string,
  ref: CapabilityRef,
  baseDir: string,
  cacheDir: string,
): string | null {
  const locator = ref.source.slice('npm:'.length);
  if (!locator.startsWith('file:')) return null;
  const archivePath = path.resolve(baseDir, locator.slice('file:'.length));
  if (!fs.existsSync(archivePath) || !archivePath.endsWith('.tgz')) {
    throw new Error('Local npm Capability source must reference an existing .tgz file');
  }
  const archiveBytes = fs.readFileSync(archivePath);
  if (ref.integrity !== undefined) {
    assertIntegrity(name, ref.integrity, archiveBytes);
  }
  const root = extractArchive(archivePath, cacheDir);
  writeCachedArchive(`${cacheDir}.tgz`, archiveBytes);
  return root;
}

function parseExactNpmSpecifier(specifier: string): { name: string; version: string } | null {
  const match = specifier.match(/^(?:(@[^/]+\/[^@]+)|([^@/]+))@([^@]+)$/);
  if (!match || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(match[3])) {
    return null;
  }
  return { name: match[1] || match[2], version: match[3] };
}

function assertExactNpmSpecifier(specifier: string): void {
  if (!parseExactNpmSpecifier(specifier)) {
    throw new Error('npm: Capability source must include an exact version');
  }
}

function readDeclaringPackage(baseDir: string): Record<string, unknown> | null {
  const packageJsonPath = path.join(baseDir, 'package.json');
  if (!fs.existsSync(packageJsonPath)) return null;
  try {
    return readPackageManifest(packageJsonPath);
  } catch {
    return null;
  }
}

function hasDirectDependency(pkg: Record<string, unknown>, name: string): boolean {
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies'] as const) {
    const bucket = pkg[key];
    if (bucket && typeof bucket === 'object' && !Array.isArray(bucket) && name in bucket) {
      return true;
    }
  }
  const bundled = pkg.bundleDependencies ?? pkg.bundledDependencies;
  return Array.isArray(bundled) && bundled.includes(name);
}

/**
 * Reuse a matching installed direct dependency of the declaring package.
 * Returns null so the exact-version `npm pack` path remains the fallback.
 */
function tryResolveInstalledNpm(ref: CapabilityRef, baseDir: string): string | null {
  if (!ref.source.startsWith('npm:') || ref.source.startsWith('npm:file:')) return null;
  const parsed = parseExactNpmSpecifier(ref.source.slice('npm:'.length));
  if (!parsed) return null;
  const declaring = readDeclaringPackage(baseDir);
  if (!declaring || !hasDirectDependency(declaring, parsed.name)) return null;
  let packageJsonPath: string;
  try {
    packageJsonPath = resolvePackageJsonPath(parsed.name, [baseDir]);
  } catch {
    return null;
  }
  let installed: { name?: unknown; version?: unknown };
  try {
    installed = readPackageManifest(packageJsonPath) as {
      name?: unknown;
      version?: unknown;
    };
  } catch {
    throw new Error(`Installed npm Capability "${parsed.name}" is not a readable package`);
  }
  if (installed.name !== parsed.name || installed.version !== parsed.version) {
    throw new Error(
      `Installed npm Capability "${String(installed.name)}@${String(installed.version)}" does not match ${parsed.name}@${parsed.version}`,
    );
  }
  return path.dirname(packageJsonPath);
}

interface SpawnCommand {
  command: string;
  argsPrefix: string[];
}

function stringOutput(value: string | Buffer | null | undefined): string {
  if (typeof value === 'string') return value;
  if (Buffer.isBuffer(value)) return value.toString('utf8');
  return '';
}

function readGithubToken(options: CapabilitySourceOptions): string | undefined {
  if (options.githubToken === null) return undefined;
  const configured = [
    options.githubToken,
    process.env.GITHUB_TOKEN,
    process.env.GH_TOKEN,
  ].find((value) => typeof value === 'string' && value.trim().length > 0);
  if (configured) return configured.trim();

  const result = spawnSync('gh', ['auth', 'token', '--hostname', 'github.com'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 5_000,
    maxBuffer: 8 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: '1' },
  });
  if (result.status !== 0 || result.error) return undefined;
  const token = stringOutput(result.stdout).trim();
  return token.length > 0 ? token : undefined;
}

function npmCommands(): SpawnCommand[] {
  if (process.platform !== 'win32') return [{ command: 'npm', argsPrefix: [] }];
  const commands: SpawnCommand[] = [
    { command: 'npm.cmd', argsPrefix: [] },
    { command: 'npm', argsPrefix: [] },
  ];
  const bundledNpm = path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js',
  );
  if (fs.existsSync(bundledNpm)) {
    commands.push({ command: process.execPath, argsPrefix: [bundledNpm] });
  }
  return commands;
}

function npmPackFailure(specifier: string, result: SpawnSyncReturns<string>): Error {
  const details = [
    result.error ? result.error.message : '',
    stringOutput(result.stderr),
    stringOutput(result.stdout),
  ]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n');
  const status =
    result.status === null || result.status === undefined
      ? 'without an exit code'
      : `with exit code ${result.status}`;
  return new Error(
    `Unable to pack npm Capability "${specifier}" ${status}`
    + (details ? `: ${details}` : ''),
  );
}

function runNpmPack(specifier: string, packDir: string): SpawnSyncReturns<string> {
  const args = ['pack', specifier, '--ignore-scripts', '--json', '--pack-destination', packDir];
  let lastResult: SpawnSyncReturns<string> | null = null;
  for (const candidate of npmCommands()) {
    const result = spawnSync(candidate.command, [...candidate.argsPrefix, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    lastResult = result;
    if (!result.error || process.platform !== 'win32') return result;
  }
  if (lastResult) return lastResult;
  throw new Error(`Unable to pack npm Capability "${specifier}": npm executable was not attempted`);
}

function resolveNpm(
  name: string,
  ref: CapabilityRef,
  baseDir: string,
  cacheDir: string,
  options: CapabilitySourceOptions,
): string {
  const local = resolveLocalNpmArchive(name, ref, baseDir, cacheDir);
  if (local) return local;

  const specifier = ref.source.slice('npm:'.length);
  assertExactNpmSpecifier(specifier);
  if (!options.forceRefresh && isPopulated(cacheDir)) {
    verifyCachedArchiveIntegrity(name, ref, cacheDir, options.frozen);
    return extractedRoot(cacheDir);
  }
  const packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-npm-pack-'));
  try {
    const result = runNpmPack(specifier, packDir);
    if (result.status !== 0) {
      throw npmPackFailure(specifier, result);
    }
    const stdout = stringOutput(result.stdout);
    let output: unknown;
    try {
      output = JSON.parse(stdout);
    } catch {
      throw new Error(`npm pack for Capability "${specifier}" did not return valid JSON`);
    }
    const filename = Array.isArray(output) ? output[0]?.filename : undefined;
    if (typeof filename !== 'string') {
      throw new Error(`npm pack for Capability "${specifier}" did not return an archive filename`);
    }
    const archivePath = path.join(packDir, filename);
    const archiveBytes = fs.readFileSync(archivePath);
    if (ref.integrity !== undefined) {
      assertIntegrity(name, ref.integrity, archiveBytes);
    }
    const root = extractArchive(archivePath, cacheDir);
    writeCachedArchive(`${cacheDir}.tgz`, archiveBytes);
    return root;
  } finally {
    fs.rmSync(packDir, { recursive: true, force: true });
  }
}

/** Both transports must populate the layout used by read-only and frozen resolution. */
function cacheGithubArchive(cacheDir: string, archive: Buffer): string {
  const archivePath = path.join(cacheDir, 'source.tgz');
  const tmpArchivePath = `${archivePath}.tmp-${process.pid}-${Date.now()}`;
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(tmpArchivePath, archive);
  try {
    const root = extractArchive(tmpArchivePath, path.join(cacheDir, 'unpacked'));
    fs.renameSync(tmpArchivePath, archivePath);
    return root;
  } catch (error) {
    fs.rmSync(tmpArchivePath, { force: true });
    throw error;
  }
}

async function resolveGithub(
  name: string,
  ref: CapabilityRef,
  cacheDir: string,
  options: CapabilitySourceOptions,
): Promise<string> {
  const repository = ref.source.slice('github:'.length);
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error('github: Capability source must use owner/repository');
  }
  if (!ref.ref) {
    if (options.frozen) {
      throw new Error('Frozen resolution requires github: Capability sources to declare ref');
    }
    console.warn(
      '[WARN] A github: Capability has no pinned ref; resolving against the '
      + 'floating default branch. Pin a ref or run `jue apply --frozen` in CI.',
    );
  }
  const unpackedDir = path.join(cacheDir, 'unpacked');
  if (!options.forceRefresh && isPopulated(unpackedDir)) {
    verifyCachedArchiveIntegrity(name, ref, cacheDir, options.frozen);
    return extractedRoot(unpackedDir);
  }
  const revision = ref.ref || 'HEAD';
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('github: Capability resolution requires a fetch implementation');
  }
  const timeoutMs = resolvePositiveLimit(
    options.fetchTimeoutMs,
    DEFAULT_FETCH_TIMEOUT_MS,
    'fetchTimeoutMs',
  );
  const maxArchiveBytes = resolvePositiveLimit(
    options.maxArchiveBytes,
    DEFAULT_MAX_ARCHIVE_BYTES,
    'maxArchiveBytes',
  );
  const githubToken = readGithubToken(options);
  const requestUrl = githubToken
    ? `https://api.github.com/repos/${repository}/tarball/${encodeURIComponent(revision)}`
    : `https://codeload.github.com/${repository}/tar.gz/${encodeURIComponent(revision)}`;
  const headers: Record<string, string> | undefined = githubToken
    ? {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${githubToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
    }
    : undefined;
  const signal = AbortSignal.timeout(timeoutMs);
  const response = await awaitWithAbort(
    fetchImpl(
      requestUrl,
      { method: 'GET', redirect: githubToken ? 'follow' : 'error', signal, ...(headers ? { headers } : {}) },
    ),
    signal,
    timeoutMs,
  );
  if (response.status === 404) {
    throw new Error(githubToken
      ? 'Unable to fetch github: Capability archive (404). Check GitHub authorization and the pinned ref.'
      : 'Unable to fetch github: Capability archive (404). Check public repository visibility and ref. ' +
        'For private sources use an installed npm: dependency or an authorized file: checkout.');
  }
  if (githubToken && (response.status === 401 || response.status === 403)) {
    throw new Error(
      `Unable to fetch github: Capability archive (${response.status}). GitHub authorization was rejected. ` +
      'Set GITHUB_TOKEN or GH_TOKEN, or sign in with gh auth login.',
    );
  }
  if (!response.ok) {
    throw new Error(`Unable to fetch github: Capability archive (${response.status})`);
  }
  const archive = await readResponseWithinLimit(response, maxArchiveBytes, signal, timeoutMs);
  if (ref.integrity !== undefined) {
    assertIntegrity(name, ref.integrity, archive);
  }
  return cacheGithubArchive(cacheDir, archive);
}

async function resolveSource(
  name: string,
  ref: CapabilityRef,
  baseDir: string,
  options: CapabilitySourceOptions,
): Promise<string> {
  if (ref.integrity !== undefined) {
    parseIntegrity(name, ref.integrity);
    if (ref.source.startsWith('file:')) {
      throw new Error(
        `Capability "${name}" integrity is only supported for archive-backed sources (npm: and github:)`,
      );
    }
  }
  const project = options.baseDir ?? baseDir;
  if (ref.source.startsWith('file:')) {
    const dir = resolveFile(ref, baseDir);
    const selected = ref.path ? safeChild(dir, ref.path) : dir;
    if (options.frozen) assertFrozenFile(project, selected, options.archiveRoot);
    return selected;
  }
  if (options.frozen && ref.source.startsWith('github:') && !/^[a-f0-9]{40}$/i.test(ref.ref ?? ''))
    throw new Error('Frozen resolution requires github sources pinned to a full commit SHA.');
  const installedRoot =
    ref.integrity === undefined ? tryResolveInstalledNpm(ref, baseDir) : null;
  if (installedRoot) {
    if (options.frozen) {
      const spec = parseExactNpmSpecifier(ref.source.slice(4))!;
      (options.checkPackage ?? lockedPackages(project))(baseDir, spec.name, installedRoot);
    }
    const selected = ref.path ? safeChild(installedRoot, ref.path) : installedRoot;
    if (!fs.existsSync(selected)) {
      throw new Error('Capability source path does not exist');
    }
    return selected;
  }

  if (options.frozen && !ref.integrity) throw new Error('Frozen archive requires integrity for ' + name);
  const cacheRoot =
    options.cacheDir || safeChild(ensureUserRuntime(os.homedir(), !options.readOnly).root, 'cache');
  const destination = capabilityCacheDestination(ref, cacheRoot);
  const mirrorDir = options.mirrorDir || process.env.AI_JUE_SOURCE_MIRROR_DIR;
  const mirrorArchive = mirrorDir
    ? path.join(mirrorDir, `${path.basename(destination)}.tgz`)
    : '';

  if (options.readOnly) {
    if (ref.source.startsWith('npm:') && !ref.source.startsWith('npm:file:')) {
      assertExactNpmSpecifier(ref.source.slice('npm:'.length));
    }
    if (options.forceRefresh) {
      throw new Error('Read-only Capability resolution cannot refresh the cache');
    }
    const cachedRoot = ref.source.startsWith('github:')
      ? path.join(destination, 'unpacked')
      : destination;
    if (!isPopulated(cachedRoot)) {
      throw new Error(
        'Read-only Capability resolution requires a populated cache; run jue apply first',
      );
    }
    verifyCachedArchiveIntegrity(name, ref, destination, options.frozen);
    const root = extractedRoot(cachedRoot);
    const selected = ref.path ? safeChild(root, ref.path) : root;
    if (!fs.existsSync(selected)) {
      throw new Error('Capability source path does not exist');
    }
    return selected;
  }

  let root: string;
  if (mirrorArchive && fs.existsSync(mirrorArchive)) {
    const archiveBytes = fs.readFileSync(mirrorArchive);
    if (ref.integrity !== undefined) {
      assertIntegrity(name, ref.integrity, archiveBytes);
    }
    if (ref.source.startsWith('github:')) {
      root = cacheGithubArchive(destination, archiveBytes);
    } else {
      root = extractArchive(mirrorArchive, destination);
      writeCachedArchive(`${destination}.tgz`, archiveBytes);
    }
  } else if (ref.source.startsWith('npm:')) {
    root = resolveNpm(name, ref, baseDir, destination, options);
  } else {
    root = await resolveGithub(name, ref, destination, options);
  }
  const selected = ref.path ? safeChild(root, ref.path) : root;
  if (!fs.existsSync(selected)) {
    throw new Error('Capability source path does not exist');
  }
  return selected;
}

interface CapabilityLoadContext {
  name: string;
  ref: CapabilityRef;
  sourceDir: string;
}

type CapabilityLoader = (ctx: CapabilityLoadContext) => Promise<MergedConfig>;

async function loadMcpCapability({ name, ref, sourceDir }: CapabilityLoadContext): Promise<MergedConfig> {
  const manifestPath = fs.existsSync(path.join(sourceDir, 'mcp.json'))
    ? path.join(sourceDir, 'mcp.json')
    : path.join(sourceDir, 'package.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`mcp Capability "${name}" is missing mcp.json or package.json`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) ?? {};
  // A miss in a declared map must never turn a connection into a package launch.
  const declared = manifest.servers ?? manifest.mcp?.servers ?? manifest.ai?.mcp?.servers;
  const binOnly = path.basename(manifestPath) === 'package.json' && manifest.bin &&
    manifest.servers === undefined && manifest.mcp === undefined &&
    manifest.ai?.mcp === undefined && manifest.mcpServers === undefined;
  const candidate = binOnly
    ? { command: 'npx', args: ['-y', manifest.name], ...ref.config }
    : !Array.isArray(declared) && declared?.[name];
  const parsed = McpServerSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(`mcp Capability "${name}" has no valid server declaration. Check servers.${name} for a command or url.`);
  }
  const server = parsed.data;
  assertNoLiteralCredentials(server, `mcp Capability "${name}"`);
  return { mcp: { servers: { [name]: server } } };
}

/**
 * One loader per Canonical leaf type. A lookup table (rather than an
 * if/else chain) keeps adding a type a single-line change and makes the
 * "one CapabilityRef -> one leaf Capability" mapping visible at a glance.
 */
const CAPABILITY_LOADERS: Record<BuiltinCapabilityType, CapabilityLoader> = {
  skill: ({ name, sourceDir, ref }) =>
    loadSkillFromDir(name, sourceDir, path.relative('.', ref.path || '.') ? 'skill' : 'source'),
  rule: ({ name, sourceDir }) => loadRuleFromDir(name, sourceDir),
  command: ({ name, sourceDir }) => loadCommandFromDir(name, sourceDir),
  agent: ({ name, sourceDir }) => loadAgentFromDir(name, sourceDir),
  hook: ({ name, sourceDir }) => loadHookFromDir(name, sourceDir),
  mcp: loadMcpCapability,
};

function convertCapability(
  name: string,
  ref: CapabilityRef,
  sourceDir: string,
): Promise<MergedConfig> {
  if (!isBuiltinCapabilityType(ref.type)) {
    throw new Error(`Capability "${name}" has no built-in loader for type "${ref.type}"`);
  }
  return CAPABILITY_LOADERS[ref.type]({ name, ref, sourceDir });
}

export async function loadCapabilityRefs(
  refs: unknown,
  baseDir: string,
  options: CapabilitySourceOptions = {},
): Promise<LoadedCapabilities> {
  if (refs === undefined) {
    return { config: {} };
  }
  if (!refs || typeof refs !== 'object' || Array.isArray(refs)) {
    throw new Error('ai.capabilities must be an object');
  }

  // Admit the selected batch before resolving any sources.
  const selected: Array<[string, CapabilityRef]> = [];
  const registry = options.registry;
  for (const name of Object.keys(refs as Record<string, unknown>).sort()) {
    const value = (refs as Record<string, unknown>)[name];
    assertCapabilityRef(name, value);
    if (options.selectedSkills && (value.type !== 'skill' ||
        (options.selectedSkills.size && !options.selectedSkills.has(name)))) continue;
    if (isExtensionCapabilityType(value.type)) {
      if (!registry) {
        throw new Error(
          `Capability type "${value.type}" requires a trusted Extension registry`,
        );
      }
      registry.identity(value.type);
    }
    selected.push([name, value]);
  }

  let config: MergedConfig = {};
  let extensions: Record<string, Record<string, unknown>> | undefined;
  for (const [name, value] of selected) {
    const forceRefresh =
      options.forceRefresh instanceof Set
        ? options.forceRefresh.has(name)
        : Boolean(options.forceRefresh);
    const resolved = await resolveSource(name, value, baseDir, { ...options, forceRefresh });
    assertNoSymlinks(resolved);
    if (isExtensionCapabilityType(value.type)) {
      // The preflight admitted this type against the same frozen registry.
      const loaded = await registry!.require(value.type).load({
        name,
        ref: value,
        sourceDir: resolved,
      });
      const parsed = registry!.parse(value.type, loaded);
      const separator = value.type.indexOf('/');
      const namespace = value.type.slice(0, separator);
      const capabilityName = value.type.slice(separator + 1);
      extensions ??= {};
      extensions[namespace] ??= {};
      const previous = extensions[namespace][capabilityName];
      extensions[namespace][capabilityName] = previous === undefined
        ? parsed
        : registry!.merge(value.type, previous, parsed);
    } else {
      const converted = await convertCapability(name, value, resolved);
      config = mergeConfigWithLayeredContext(config, converted);
    }
  }
  return { config, ...(extensions ? { extensions } : {}) };
}
