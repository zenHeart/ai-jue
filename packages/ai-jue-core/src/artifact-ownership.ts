import fs from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'node:util';
import * as yaml from 'js-yaml';
import { artifactContentBytes, assertArtifactChange, hashArtifactContent, type ArtifactChange } from './artifact-change';
import {
  AI_JUE_END_TAG,
  AI_JUE_START_TAG,
  computeManagedMarkdown,
  extractManagedContent,
  stripManagedBlocksPreservingText,
} from './merge-strategies';
import { resolvePathWithinRoot } from './path-safety';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function readText(content: string | Buffer, label: string): string {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) {
    throw new Error(`${label} must be valid UTF-8 text for ownership validation`);
  }
  return text;
}

function parseStructuredText(filePath: string, text: string): unknown {
  if (/\.ya?ml$/i.test(filePath)) return yaml.load(text);
  return JSON.parse(text);
}

function validateManagedBlock(
  change: ArtifactChange,
  currentText: string | undefined,
): string | undefined {
  if (change.kind === 'delete') {
    return stripManagedBlocksPreservingText(currentText ?? '').length > 0
      ? `ArtifactChange ownership "managed-block" cannot delete user content: ${change.path}`
      : undefined;
  }
  if (change.content === undefined) {
    return `ArtifactChange for "${change.path}" is missing content`;
  }
  const desiredText = readText(artifactContentBytes(change.content), 'ArtifactChange.content');
  if (currentText !== undefined && desiredText === stripManagedBlocksPreservingText(currentText)) {
    return undefined;
  }
  if (!desiredText.includes(AI_JUE_START_TAG) || !desiredText.includes(AI_JUE_END_TAG)) {
    return `ArtifactChange ownership "managed-block" requires an AI-JUE managed block: ${change.path}`;
  }
  const canonical = computeManagedMarkdown(currentText, extractManagedContent(desiredText));
  return canonical === desiredText
    ? undefined
    : `ArtifactChange ownership "managed-block" would modify content outside the managed block: ${change.path}`;
}

function validateMergedKeys(
  filePath: string,
  change: ArtifactChange,
  currentText: string | undefined,
): string | undefined {
  if (!change.ownedKeys || change.ownedKeys.length === 0) {
    return `ArtifactChange ownership "merged-keys" requires ownedKeys: ${change.path}`;
  }
  let before: Record<string, unknown> = {};
  if (currentText !== undefined) {
    let parsed: unknown;
    try {
      parsed = parseStructuredText(filePath, currentText);
    } catch {
      return `ArtifactChange ownership "merged-keys" cannot read existing structured content: ${change.path}`;
    }
    if (!isPlainObject(parsed)) {
      return `ArtifactChange ownership "merged-keys" requires a plain object document: ${change.path}`;
    }
    before = parsed;
  }

  if (change.kind === 'delete') {
    return Object.keys(before).some((key) => !change.ownedKeys!.includes(key))
      ? `ArtifactChange ownership "merged-keys" cannot delete unowned keys: ${change.path}`
      : undefined;
  }
  if (change.content === undefined) {
    return `ArtifactChange for "${change.path}" is missing content`;
  }
  const desiredText = readText(artifactContentBytes(change.content), 'ArtifactChange.content');
  let parsed: unknown;
  try {
    parsed = parseStructuredText(filePath, desiredText);
  } catch {
    return `ArtifactChange ownership "merged-keys" requires valid structured content: ${change.path}`;
  }
  if (!isPlainObject(parsed)) {
    return `ArtifactChange ownership "merged-keys" requires a plain object document: ${change.path}`;
  }
  const after = parsed;
  const unownedChange = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !change.ownedKeys!.includes(key))
    .find((key) => !isDeepStrictEqual(before[key], after[key]));
  return unownedChange !== undefined
    ? `ArtifactChange ownership "merged-keys" would modify unowned key "${unownedChange}": ${change.path}`
    : undefined;
}

/**
 * Validates that a proposed write stays inside the Adapter-declared ownership
 * region. Missing ownership metadata and symlink path segments fail closed.
 */
export function validateArtifactOwnership(
  root: string,
  change: ArtifactChange,
): string | undefined {
  if (change.ownership === 'full') return undefined;
  let absolutePath: string;
  try {
    absolutePath = resolvePathWithinRoot(root, change.path, { rejectSymlinks: true });
  } catch (error) {
    return `ArtifactChange ownership "${change.ownership}" has an unsafe path: ${change.path}`;
  }
  const stat = fs.existsSync(absolutePath) ? fs.lstatSync(absolutePath) : undefined;
  if (stat && !stat.isFile()) {
    return `ArtifactChange ownership "${change.ownership}" requires a regular file: ${change.path}`;
  }
  const currentText = stat
    ? readText(fs.readFileSync(absolutePath), 'Existing Artifact content')
    : undefined;
  return change.ownership === 'managed-block'
    ? validateManagedBlock(change, currentText)
    : validateMergedKeys(absolutePath, change, currentText);
}


/** Combine independently planned writes only when each owns disjoint JSON
 * top-level keys and proves the same current baseline. Validate each original
 * plan before combining it so a wider union cannot conceal unowned edits.
 */
function composeJsonChanges(root: string, group: ArtifactChange[]): ArtifactChange {
  const first = group[0];
  const conflict = () => new Error('Conflicting contributed Artifact changes: ' + first.path);
  if (!/\.json$/i.test(first.path) || group.some(change =>
    change.kind === 'delete' || change.kind !== first.kind ||
    change.ownership !== 'merged-keys' || change.target !== first.target ||
    change.scope !== first.scope || change.beforeHash !== first.beforeHash ||
    change.atomicState !== 'planned' || !change.ownedKeys?.length
  )) throw conflict();

  const absolute = resolvePathWithinRoot(root, first.path, { rejectSymlinks: true });
  for (const change of group) {
    if (validateArtifactOwnership(root, change)) throw conflict();
  }
  const before = fs.existsSync(absolute) ? fs.readFileSync(absolute) : null;
  if ((before === null ? null : hashArtifactContent(before)) !== first.beforeHash) throw conflict();
  const merged = new Map<string, unknown>();
  const owned = new Map<string, { present: boolean; value: unknown }>();
  try {
    const initial: unknown = before === null ? {} : JSON.parse(readText(before, 'Existing Artifact content'));
    if (!isPlainObject(initial)) throw conflict();
    for (const [key, value] of Object.entries(initial)) merged.set(key, value);
    for (const change of group) {
      const desired: unknown = JSON.parse(readText(artifactContentBytes(change.content!), 'ArtifactChange.content'));
      if (!isPlainObject(desired)) throw conflict();
      for (const key of change.ownedKeys!) {
        if (owned.has(key)) throw conflict();
        owned.set(key, { present: Object.prototype.hasOwnProperty.call(desired, key), value: desired[key] });
      }
    }
  } catch {
    throw conflict();
  }
  const ownedKeys = [...owned.keys()].sort();
  for (const key of ownedKeys) {
    const entry = owned.get(key)!;
    if (entry.present) merged.set(key, entry.value);
    else merged.delete(key);
  }
  const value = Object.fromEntries(merged);
  const content = JSON.stringify(value, null, 2);
  if (!isDeepStrictEqual(value, JSON.parse(content))) throw conflict();
  const risk = group.some(change => change.risk === 'high') ? 'high'
    : group.some(change => change.risk === 'medium') ? 'medium' : 'low';
  return { ...first, ownedKeys, content, afterHash: hashArtifactContent(content), risk,
    requiresApproval: group.some(change => change.requiresApproval) };
}

/** Keep the original Adapter plan unchanged except where contributions share
 * a physical path. The resulting plan still goes through the Core executor.
 */
export function composeContributedArtifactChanges(
  root: string, base: ArtifactChange[], contributed: ArtifactChange[],
): ArtifactChange[] {
  if (!contributed.length) return base;
  const all = [...base, ...contributed];
  for (const change of all) assertArtifactChange(change);
  const keyFor = (change: ArtifactChange) => path.resolve(root, change.path);
  const groups = new Map<string, ArtifactChange[]>();
  for (const change of contributed) groups.set(keyFor(change), []);
  for (const change of all) groups.get(keyFor(change))?.push(change);
  const emitted = new Set<string>();
  return all.flatMap(change => {
    const key = keyFor(change);
    const group = groups.get(key);
    if (!group) return [change];
    if (emitted.has(key)) return [];
    emitted.add(key);
    return [group.length === 1 ? change : composeJsonChanges(root, group)];
  });
}
