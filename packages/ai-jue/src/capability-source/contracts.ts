import type { CapabilityRegistry } from 'ai-jue-core';
import type { MergedConfig } from '../config';

export interface CapabilitySourceOptions {
  /** Directory that owns the configuration and local dependency tree. */
  baseDir?: string;
  /** Restrict directory reads when projecting selected skills. Empty selects all skills. */
  selectedSkills?: ReadonlySet<string>;
  cacheDir?: string;
  fetch?: typeof fetch;
  /** Runtime-only GitHub token for private github: sources. Never persisted or logged. */
  githubToken?: string | null;
  /** Timeout in milliseconds for remote archive fetches (default: 30_000). */
  fetchTimeoutMs?: number;
  /** Maximum archive size in bytes for remote fetches (default: 64 MiB). */
  maxArchiveBytes?: number;
  frozen?: boolean;
  /** Verified npm archive owning this preset’s references, scoped to this layer only. */
  archiveRoot?: string;
  checkPackage?: ReturnType<typeof import('../frozen').lockedPackages>;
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
      if (!Object.prototype.hasOwnProperty.call(result, namespace)) result[namespace] = {};
      for (const [name, value] of Object.entries(values)) {
        const previous = Object.prototype.hasOwnProperty.call(result[namespace], name) ? result[namespace][name] : undefined;
        const type = `${namespace}/${name}`;
        result[namespace][name] = previous === undefined
          ? value
          : registry.merge(type, previous, value);
      }
    }
  }
  return result;
}
