import fs from 'fs';
import type { CapabilityRef, CapabilityRegistry } from 'ai-jue-core';
import type { MergedConfig } from '../config';

export interface CapabilityLockEntry {
  type: CapabilityRef['type'];
  contentHash: string;
  locatorHash: string;
  sourceType: 'file' | 'npm' | 'github';
  registration?: {
    type: string;
    version: string;
    owner: string;
  };
}

export interface CapabilitySourceOptions {
  /** Directory that owns the configuration and local dependency tree. */
  baseDir?: string;
  /** Restrict directory reads when projecting selected skills. Empty selects all skills. */
  selectedSkills?: ReadonlySet<string>;
  cacheDir?: string;
  fetch?: typeof fetch;
  /** Timeout in milliseconds for remote archive fetches (default: 30_000). */
  fetchTimeoutMs?: number;
  /** Maximum archive size in bytes for remote fetches (default: 64 MiB). */
  maxArchiveBytes?: number;
  frozen?: boolean;
  mirrorDir?: string;
  /** For dry-run/check/diagnostics: permit direct files and populated caches only. */
  readOnly?: boolean;
  /** `true` forces every Capability to bypass the cache; a name set scopes the bypass to those Capabilities only. */
  forceRefresh?: boolean | ReadonlySet<string>;
  /** Frozen registry assembled from explicitly trusted Extensions. */
  registry?: CapabilityRegistry;
}

export interface LoadedCapabilities {
  config: MergedConfig;
  extensions?: Record<string, Record<string, unknown>>;
  lock: { version: 1; capabilities: Record<string, CapabilityLockEntry> };
}

export function mergeCapabilityLocks(
  ...locks: Array<LoadedCapabilities['lock']>
): LoadedCapabilities['lock'] {
  return {
    version: 1,
    capabilities: Object.assign({}, ...locks.map((lock) => lock.capabilities)),
  };
}

export function mergeCapabilityExtensions(
  left: Record<string, Record<string, unknown>> | undefined,
  right: Record<string, Record<string, unknown>> | undefined,
  registry?: CapabilityRegistry,
): Record<string, Record<string, unknown>> | undefined {
  if (!left && !right) return undefined;
  if (!registry) {
    throw new Error('Extension Capability values require a frozen registry');
  }
  const result: Record<string, Record<string, unknown>> = {};
  for (const source of [left, right]) {
    if (!source) continue;
    for (const [namespace, values] of Object.entries(source)) {
      result[namespace] ??= {};
      for (const [name, value] of Object.entries(values)) {
        const previous = result[namespace][name];
        const type = `${namespace}/${name}`;
        result[namespace][name] = previous === undefined
          ? value
          : registry.merge(type, previous, value);
      }
    }
  }
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

/** Reads and validates an existing version 1 `ai-jue.lock`. */
export function readCapabilityLock(lockPath: string): LoadedCapabilities['lock'] | null {
  if (!fs.existsSync(lockPath)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to parse ai-jue.lock: ${detail}`);
  }
  if (
    !isPlainObject(parsed) ||
    parsed.version !== 1 ||
    !isPlainObject(parsed.capabilities)
  ) {
    throw new Error('Invalid ai-jue.lock format: expected version 1 with a capabilities object');
  }
  for (const [name, entry] of Object.entries(parsed.capabilities)) {
    if (
      !isPlainObject(entry) ||
      typeof entry.contentHash !== 'string' ||
      entry.contentHash.length === 0
    ) {
      throw new Error(`Invalid ai-jue.lock entry for Capability "${name}"`);
    }
  }
  return parsed as unknown as LoadedCapabilities['lock'];
}

/** Verifies every resolved Capability entry against a pre-read lock. */
export function verifyCapabilityLock(
  resolved: LoadedCapabilities['lock'],
  expected: LoadedCapabilities['lock'] | null,
): void {
  const resolvedEntries = Object.entries(resolved.capabilities);
  if (resolvedEntries.length === 0) return;
  if (!expected) {
    throw new Error('Frozen resolution requires an existing ai-jue.lock; run jue apply without --frozen first');
  }
  for (const [name, actual] of resolvedEntries) {
    const locked = expected.capabilities[name];
    if (!locked) {
      throw new Error(`Frozen resolution failed: Capability "${name}" is missing from ai-jue.lock`);
    }
    if (locked.contentHash !== actual.contentHash) {
      throw new Error(`Frozen resolution failed: Capability "${name}" contentHash does not match ai-jue.lock`);
    }
    if (locked.locatorHash !== undefined && locked.locatorHash !== actual.locatorHash) {
      throw new Error(`Frozen resolution failed: Capability "${name}" locatorHash does not match ai-jue.lock`);
    }
    if (locked.type !== undefined && locked.type !== actual.type) {
      throw new Error(`Frozen resolution failed: Capability "${name}" type does not match ai-jue.lock`);
    }
    if (locked.sourceType !== undefined && locked.sourceType !== actual.sourceType) {
      throw new Error(`Frozen resolution failed: Capability "${name}" sourceType does not match ai-jue.lock`);
    }
  }
}
