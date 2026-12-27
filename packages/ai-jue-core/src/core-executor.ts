import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  ArtifactChange,
  ArtifactResult,
  artifactContentBytes,
  assertArtifactChange,
  hashArtifactContent,
  hashArtifactDirectory,
} from './artifact-change';
import type { ApplyScope } from './extension-host';
import { validateArtifactOwnership } from './artifact-ownership';
import {
  PathSafetyError,
  isWithinRoot,
  resolvePathWithinRoot,
} from './path-safety';

export type ExecutionStatus =
  | 'no-change'
  | 'pending'
  | 'applied'
  | 'blocked-conflict'
  | 'blocked-unauthorized'
  | 'rolled-back';

export type DriftReason = 'modified' | 'missing' | 'unexpected-exists' | 'ownership';

export interface DriftConflict {
  path: string;
  reason: DriftReason;
  expectedHash: string | null;
  actualHash: string | null;
  detail?: string;
}

export interface ExecutionOptions {
  /** Artifact-root-relative paths whose `requiresApproval: true` change is authorized to run. */
  authorizedTargets?: ReadonlySet<string>;
  /** Scope authorized by the current apply invocation. */
  expectedScope?: ApplyScope;
}

export interface ExecutionPlan {
  /** Changes whose precondition holds and (if gated) is authorized — safe to write. */
  pending: ArtifactChange[];
  /** On-disk state doesn't match what the change assumed; the whole batch blocks. */
  conflicts: DriftConflict[];
  /** Precondition holds but the change needs approval that wasn't granted. */
  unauthorized: ArtifactChange[];
}

export interface ExecutionResult extends ExecutionPlan {
  status: ExecutionStatus;
  results: ArtifactResult[];
  error?: string;
}

export interface BatchExecutionEntry {
  root: string;
  changes: ArtifactChange[];
  options?: ExecutionOptions;
}
/**
 * Resolves a target through its deepest existing parent so an Adapter cannot
 * escape the Core-authorized root through an existing symbolic link.
 */
function absolutePathFor(root: string, relativePath: string): string {
  try {
    return resolvePathWithinRoot(root, relativePath);
  } catch (error) {
    if (error instanceof PathSafetyError) {
      if (error.code === 'dangling-symlink') {
        throw new Error(`ArtifactChange.path traverses a dangling symlink: ${relativePath}`);
      }
      if (error.code === 'symlink-escape') {
        throw new Error(`ArtifactChange.path escapes the authorized root through a symlink: ${relativePath}`);
      }
      throw new Error(`ArtifactChange.path escapes the authorized root: ${relativePath}`);
    }
    throw error;
  }
}

function currentHash(root: string, relativePath: string): string | null {
  const absolute = absolutePathFor(root, relativePath);
  if (!fs.existsSync(absolute)) return null;
  const stat = fs.lstatSync(absolute);
  if (stat.isSymbolicLink()) {
    return hashArtifactContent(fs.readlinkSync(absolute, { encoding: 'buffer' }));
  }
  if (stat.isDirectory()) return hashArtifactDirectory(absolute);
  if (stat.isFile()) return hashArtifactContent(fs.readFileSync(absolute));
  throw new Error(`Unsupported special file type in artifact path: ${relativePath}`);
}

function driftReasonFor(
  kind: ArtifactChange['kind'],
  expectedHash: string | null,
  actualHash: string | null,
): DriftReason | undefined {
  if (kind === 'create') {
    return actualHash !== null ? 'unexpected-exists' : undefined;
  }
  // update / delete: the target must currently exist and match the recorded beforeHash.
  if (expectedHash === null) return undefined; // no known prior state to verify against
  if (actualHash === null) return 'missing';
  if (actualHash !== expectedHash) return 'modified';
  return undefined;
}

/**
 * Classifies each ArtifactChange against real on-disk state without writing
 * anything: already-satisfied changes (afterHash already on disk) are
 * dropped for idempotency, changes whose beforeHash no longer matches the
 * file become conflicts, and `requiresApproval` changes not covered by
 * `authorizedTargets` become unauthorized. This is the zero-write primitive
 * behind both `--dry-run` and `--check`.
 */
export function planExecution(
  root: string,
  changes: ArtifactChange[],
  options: ExecutionOptions = {},
): ExecutionPlan {
  const pending: ArtifactChange[] = [];
  const conflicts: DriftConflict[] = [];
  const unauthorized: ArtifactChange[] = [];

  for (const change of changes) {
    assertArtifactChange(change);
    if (options.expectedScope !== undefined && change.scope !== options.expectedScope) {
      throw new Error(
        `ArtifactChange.scope "${change.scope}" does not match authorized apply scope "${options.expectedScope}"`,
      );
    }
    const actualHash = currentHash(root, change.path);
    const ownershipDetail = validateArtifactOwnership(root, change);
    if (ownershipDetail) {
      conflicts.push({
        path: change.path,
        reason: 'ownership',
        expectedHash: change.beforeHash,
        actualHash,
        detail: ownershipDetail,
      });
      continue;
    }

    if (change.afterHash !== null && actualHash === change.afterHash) {
      continue; // desired state already on disk
    }

    const reason = driftReasonFor(change.kind, change.beforeHash, actualHash);
    if (reason) {
      conflicts.push({ path: change.path, reason, expectedHash: change.beforeHash, actualHash });
      continue;
    }

    if (change.requiresApproval && !options.authorizedTargets?.has(change.path)) {
      unauthorized.push(change);
      continue;
    }

    pending.push(change);
  }

  return { pending, conflicts, unauthorized };
}

function statusForPlan(plan: ExecutionPlan): ExecutionStatus {
  if (plan.conflicts.length > 0) return 'blocked-conflict';
  if (plan.unauthorized.length > 0) return 'blocked-unauthorized';
  if (plan.pending.length > 0) return 'pending';
  return 'no-change';
}

/**
 * Read-only variant of `applyExecution`: computes the same plan and never
 * writes, reporting `'pending'` when changes would still be needed (the
 * signal `jue apply --check` fails CI on).
 */
export function checkExecution(
  root: string,
  changes: ArtifactChange[],
  options: ExecutionOptions = {},
): ExecutionResult {
  const plan = planExecution(root, changes, options);
  return { ...plan, status: statusForPlan(plan), results: [] };
}

interface Snapshot {
  root: string;
  change: ArtifactChange;
  existed: boolean;
  originalKind: 'missing' | 'file' | 'directory';
  originalContent: Buffer | null;
  originalMode?: number;
  backupDirectory: string | null;
  createdParentDirectories: string[];
}

/**
 * Allocates a temporary backup directory guaranteed to lie outside `realRoot`
 * so directory snapshots never self-reference the artifact tree being modified.
 */
function createSnapshotBackupDir(realRoot: string): string {
  const realTmpDir = fs.realpathSync(os.tmpdir());
  if (!isWithinRoot(realRoot, realTmpDir)) {
    return fs.mkdtempSync(path.join(realTmpDir, 'jue-core-snapshot-'));
  }
  const parentOfRoot = path.dirname(realRoot);
  if (parentOfRoot !== realRoot && !isWithinRoot(realRoot, parentOfRoot)) {
    return fs.mkdtempSync(path.join(parentOfRoot, 'jue-core-snapshot-'));
  }
  throw new Error(`Cannot allocate snapshot backup directory outside artifact root: ${realRoot}`);
}

/**
 * Recursively copies an existing directory into an isolated backup directory
 * before a write or delete so rollback can restore every file (byte-for-byte)
 * and every subdirectory (including empty ones).
 */
function backupDirectoryForSnapshot(realRoot: string, absolute: string): string {
  const backupDirectory = createSnapshotBackupDir(realRoot);
  try {
    fs.cpSync(absolute, path.join(backupDirectory, 'content'), {
      recursive: true,
      verbatimSymlinks: true,
    });
    return backupDirectory;
  } catch (error) {
    fs.rmSync(backupDirectory, { force: true, recursive: true });
    throw error;
  }
}

function snapshotBeforeWrite(root: string, change: ArtifactChange): Snapshot {
  const absolute = absolutePathFor(root, change.path);
  const existed = fs.existsSync(absolute);
  const realRoot = fs.realpathSync(root);
  const createdParentDirectories: string[] = [];
  let parent = path.dirname(absolute);
  while (parent !== realRoot && isWithinRoot(realRoot, parent)) {
    try {
      fs.lstatSync(parent);
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        createdParentDirectories.push(parent);
        parent = path.dirname(parent);
        continue;
      }
      if (code === 'ENOTDIR') break;
      throw error;
    }
  }
  if (!existed) {
    return {
      root,
      change,
      existed: false,
      originalKind: 'missing',
      originalContent: null,
      backupDirectory: null,
      createdParentDirectories,
    };
  }
  if (fs.statSync(absolute).isDirectory()) {
    return {
      root,
      change,
      existed: true,
      originalKind: 'directory',
      originalContent: null,
      backupDirectory: backupDirectoryForSnapshot(realRoot, absolute),
      createdParentDirectories,
    };
  }
  return {
    root,
    change,
    existed: true,
    originalKind: 'file',
    originalContent: fs.readFileSync(absolute),
    originalMode: fs.statSync(absolute).mode & 0o777,
    backupDirectory: null,
    createdParentDirectories,
  };
}

function writeOne(root: string, change: ArtifactChange): void {
  const absolute = absolutePathFor(root, change.path);
  if (change.kind === 'delete') {
    fs.rmSync(absolute, { force: true, recursive: true });
    return;
  }
  if (change.content === undefined) {
    throw new Error(`ArtifactChange for "${change.path}" is missing content`);
  }
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  // Confirmed restores must not expose private bytes before their original mode is reinstated.
  fs.writeFileSync(absolute, artifactContentBytes(change.content),
    change.kind === 'create' && change.requiresApproval ? { mode: 0o600, flag: 'wx' } : undefined);
}

function restoreSnapshot(root: string, snapshot: Snapshot): void {
  const absolute = absolutePathFor(root, snapshot.change.path);
  if (snapshot.existed) {
    if (snapshot.originalKind === 'directory') {
      if (snapshot.backupDirectory === null) {
        throw new Error(`Missing directory backup for rollback: ${snapshot.change.path}`);
      }
      try {
        fs.rmSync(absolute, { force: true, recursive: true });
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
      }
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      fs.cpSync(path.join(snapshot.backupDirectory, 'content'), absolute, {
        recursive: true,
        verbatimSymlinks: true,
      });
      return;
    }
    try {
      if (fs.lstatSync(absolute).isDirectory()) {
        fs.rmSync(absolute, { force: true, recursive: true });
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
    }
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, snapshot.originalContent!, { mode: snapshot.originalMode });
    return;
  }
  // The write that failed may never have created `absolute` — e.g. a parent
  // path component is a plain file (ENOTDIR on mkdir). On Linux, rmSync of
  // such a path throws ENOTDIR even with force:true; treat that as "already
  // clean" so earlier snapshots in the reverse-rollback loop still run.
  try {
    fs.rmSync(absolute, { force: true, recursive: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
  }
  for (const directory of snapshot.createdParentDirectories) {
    try {
      fs.rmdirSync(directory);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR' && code !== 'ENOTEMPTY') {
        throw error;
      }
    }
  }
}

function cleanupSnapshots(snapshots: Snapshot[]): void {
  for (const snapshot of snapshots) {
    if (snapshot.backupDirectory !== null) {
      fs.rmSync(snapshot.backupDirectory, { force: true, recursive: true });
    }
  }
}

interface AtomicOutcome {
  status: 'applied' | 'rolled-back';
  results: ArtifactResult[];
  error?: string;
}

/**
 * Applies pending changes atomically: each write is snapshotted immediately
 * before it happens, so a later failure in the same batch restores every
 * change already applied this call (original bytes, original directory trees,
 * or deletes what didn't exist before). Never partially commits a batch, and
 * always cleans up temporary directory backups once the batch settles.
 */
function applyAtomically(root: string, pending: ArtifactChange[]): AtomicOutcome {
  const snapshots: Snapshot[] = [];
  const results: ArtifactResult[] = [];
  try {
    for (const change of pending) {
      snapshots.push(snapshotBeforeWrite(root, change));
      writeOne(root, change);
      results.push({ change: { ...change, atomicState: 'applied' }, applied: true });
    }
    return { status: 'applied', results };
  } catch (error) {
    for (const snapshot of [...snapshots].reverse()) {
      restoreSnapshot(root, snapshot);
    }
    return { status: 'rolled-back', results: [], error: (error as Error).message };
  } finally {
    cleanupSnapshots(snapshots);
  }
}

/**
 * The Core execution loop: plans against real on-disk state, blocks the
 * entire batch with zero writes on conflict or missing authorization, and
 * otherwise applies every pending change atomically with rollback on
 * failure. A second call with the same `changes` against the resulting
 * state reports `'no-change'` (idempotent).
 */
export function applyExecution(
  root: string,
  changes: ArtifactChange[],
  options: ExecutionOptions = {},
): ExecutionResult {
  const plan = planExecution(root, changes, options);
  if (plan.conflicts.length > 0 || plan.unauthorized.length > 0) {
    return { ...plan, status: statusForPlan(plan), results: [] };
  }
  if (plan.pending.length === 0) {
    return { ...plan, status: 'no-change', results: [] };
  }
  const outcome = applyAtomically(root, plan.pending);
  return { ...plan, ...outcome };
}

/**
 * Applies several artifact batches as one transaction. Every entry is
 * planned before the first write. If a later entry fails, snapshots for all
 * touched paths restore the complete pre-batch state across every root.
 */
export function applyExecutionBatch(entries: BatchExecutionEntry[]): ExecutionResult[];
export function applyExecutionBatch(entries: BatchExecutionEntry[], verify: () => Promise<void>): Promise<ExecutionResult[]>;
export function applyExecutionBatch(
  entries: BatchExecutionEntry[],
  verify?: () => Promise<void>,
): ExecutionResult[] | Promise<ExecutionResult[]> {
  const plans = entries.map(({ root, changes, options }) => ({
    root,
    options,
    plan: planExecution(root, changes, options),
  }));

  if (plans.some(({ plan }) => plan.conflicts.length > 0 || plan.unauthorized.length > 0)) {
    const blocked = plans.map(({ plan }) => ({ ...plan, status: statusForPlan(plan), results: [] }));
    return verify ? Promise.resolve(blocked) : blocked;
  }

  if (!verify && plans.every(({ plan }) => plan.pending.length === 0)) {
    return plans.map(({ plan }) => ({ ...plan, status: 'no-change', results: [] }));
  }

  const snapshots: Snapshot[] = [];
  const seen = new Set<string>();
  let rollbackErrors = 0;
  const batchError = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);
  const rootDepth = (root: string): number =>
    path.resolve(root).split(path.sep).filter(Boolean).length;

  const rollback = (error: unknown): ExecutionResult[] => {
    const ordered = snapshots
      .map((snapshot, index) => ({ snapshot, index }))
      .sort((left, right) =>
        rootDepth(left.snapshot.root) - rootDepth(right.snapshot.root) ||
        right.index - left.index,
      );
    for (const { snapshot } of ordered) {
      try {
        restoreSnapshot(snapshot.root, snapshot);
      } catch {
        rollbackErrors += 1;
      }
    }
    const baseMessage = batchError(error);
    const message = rollbackErrors > 0
      ? `${baseMessage}; rollback incomplete (${rollbackErrors} snapshot(s) failed)`
      : baseMessage;
    return plans.map(({ plan }) => ({
      ...plan,
      status: 'rolled-back',
      results: [],
      error: message,
    }));
  };
  const cleanup = () => {
    if (rollbackErrors === 0) cleanupSnapshots(snapshots);
  };
  let deferred = false;
  try {
    for (const { root, plan } of plans) {
      for (const change of plan.pending) {
        const key = `${path.resolve(root)}\0${change.path}`;
        if (seen.has(key)) continue;
        seen.add(key);
        snapshots.push(snapshotBeforeWrite(root, change));
      }
    }

    const results: ExecutionResult[] = [];
    for (const { root, options, plan } of plans) {
      const result = applyExecution(root, plan.pending, options);
      results.push(result);
      if (
        result.status === 'rolled-back' ||
        result.status === 'blocked-conflict' ||
        result.status === 'blocked-unauthorized'
      ) {
        throw new Error(result.error ?? `Batch entry ended with status ${result.status}`);
      }
    }
    if (verify) {
      deferred = true;
      return Promise.resolve().then(verify).then(() => results, rollback).finally(cleanup);
    }
    return results;
  } catch (error) {
    const results = rollback(error);
    return verify ? Promise.resolve(results) : results;
  } finally {
    if (!deferred) cleanup();
  }
}

/**
 * Convenience wrapper for callers materializing `write()` output into an
 * isolated directory without inspecting the full execution result.
 */
export function applyChangesOrThrow(
  root: string,
  changes: ArtifactChange[],
  options: ExecutionOptions = {},
): ArtifactResult[] {
  const result = applyExecution(root, changes, options);
  if (result.status === 'applied' || result.status === 'no-change') {
    return result.results;
  }
  if (result.status === 'blocked-conflict') {
    const detail = result.conflicts
      .map((c) => `${c.path} (${c.reason}${c.detail ? `: ${c.detail}` : ''})`)
      .join(', ');
    throw new Error(`applyChangesOrThrow: conflicting on-disk state for: ${detail}`);
  }
  if (result.status === 'blocked-unauthorized') {
    const detail = result.unauthorized.map((c) => c.path).join(', ');
    throw new Error(`applyChangesOrThrow: unauthorized changes for: ${detail}`);
  }
  throw new Error(`applyChangesOrThrow: rolled back — ${result.error}`);
}
