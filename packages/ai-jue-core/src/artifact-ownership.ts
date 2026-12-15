import fs from 'fs';
import { isDeepStrictEqual } from 'node:util';
import * as yaml from 'js-yaml';
import { artifactContentBytes, type ArtifactChange } from './artifact-change';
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
