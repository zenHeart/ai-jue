import fs from 'fs';
import path from 'path';

const UNSAFE_MERGE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNoUnsafeMergeKeys(value: unknown): void {
  if (typeof value !== 'object' || value === null) return;
  for (const key of Object.keys(value)) {
    if (UNSAFE_MERGE_KEYS.has(key)) {
      throw new Error('Unsafe JSON merge key');
    }
    assertNoUnsafeMergeKeys((value as Record<string, unknown>)[key]);
  }
}

/** Copy only changed object branches. Validating once at the boundary avoids
 * repeatedly traversing every descendant at each level of a nested merge. */
function mergeObjects(target: Record<string, unknown>, source: Record<string, unknown>) {
  const result = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const previous = target[key];
    result[key] = isJsonObject(previous) && isJsonObject(value)
      ? mergeObjects(previous, value)
      : value;
  }
  return result;
}

export function deepMerge(target: unknown, source: unknown): Record<string, any> {
  if (!isJsonObject(target) || !isJsonObject(source)) {
    throw new Error('JSON merge inputs must be objects');
  }
  assertNoUnsafeMergeKeys(target);
  assertNoUnsafeMergeKeys(source);
  return mergeObjects(target, source);
}

export const AI_JUE_START_TAG = '<!-- AI-JUE:START -->';
export const AI_JUE_END_TAG = '<!-- AI-JUE:END -->';
const ESCAPED_START = AI_JUE_START_TAG.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ESCAPED_END = AI_JUE_END_TAG.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MANAGED_BLOCK_PATTERN = `${ESCAPED_START}[\\s\\S]*?${ESCAPED_END}`;
const MANAGED_BLOCK_RE = new RegExp(MANAGED_BLOCK_PATTERN, 'g');
const ORPHAN_TAG_RE = new RegExp(`^\\s*(?:${ESCAPED_START}|${ESCAPED_END})\\s*$`, 'gm');
const MANAGED_BLOCK_CONTENT_RE = new RegExp(`${ESCAPED_START}\\r?\\n([\\s\\S]*?)\\r?\\n${ESCAPED_END}`);

/** Removes only complete managed blocks, preserving every other byte. */
export function stripManagedBlocksPreservingText(content: string): string {
  return content.replace(MANAGED_BLOCK_RE, '');
}

/**
 * Strips `<!-- AI-JUE:START -->...<!-- AI-JUE:END -->` managed blocks
 * (and any orphan tags) from the given markdown content.
 */
export function stripManagedBlock(content: string): string {
    return content
        .replace(MANAGED_BLOCK_RE, '')
        .replace(ORPHAN_TAG_RE, '')
        .trim();
}

/**
 * The complement of `stripManagedBlock`: returns only what Jue owns — the
 * content between `AI-JUE:START/END` when a managed block exists, or the
 * whole trimmed content when it doesn't yet (a native file Jue has never
 * written to, so the whole thing is fair game to read as Jue-managed).
 */
export function extractManagedContent(content: string): string {
    const match = content.match(MANAGED_BLOCK_CONTENT_RE);
    return match ? match[1].trim() : content.trim();
}

/**
 * Pure "Smart Coexistence" computation: merges new managed content into an
 * existing file's content (or produces a fresh managed block when there is
 * no existing content), without touching the filesystem. `generateMarkdownFile`
 * and any Adapter `write()` that needs the identical merge semantics both
 * call this, so the two never drift apart.
 */
export function computeManagedMarkdown(existingContent: string | undefined, content: string): string {
    const cleanContent = stripManagedBlock(content);
    const block = existingContent === undefined ? null : new RegExp(MANAGED_BLOCK_PATTERN).exec(existingContent);
    const newline = block?.[0].startsWith(AI_JUE_START_TAG + '\r\n') ? '\r\n' : '\n';
    const managedContent = `${AI_JUE_START_TAG}${newline}${cleanContent}${newline}${AI_JUE_END_TAG}`;

    if (existingContent === undefined) {
        return managedContent;
    }
    if (block) {
        const prefix = existingContent.slice(0, block.index);
        const suffix = stripManagedBlocksPreservingText(
            existingContent.slice(block.index + block[0].length),
        );
        return `${prefix}${managedContent}${suffix}`;
    }
    const separator = existingContent.length === 0
        ? ''
        : existingContent.endsWith('\n\n')
            ? ''
            : existingContent.endsWith('\n')
                ? '\n'
                : '\n\n';
    return `${existingContent}${separator}${managedContent}`;
}

/**
 * Generates a Markdown file with "Smart Coexistence" strategy.
 */
export function generateMarkdownFile(filePath: string, content: string) {
    const existingContent = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : undefined;
    const finalContent = computeManagedMarkdown(existingContent, content);

    if (existingContent !== undefined) {
        if (existingContent.trim() === finalContent.trim()) {
            return;
        }
    } else {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    fs.writeFileSync(filePath, finalContent);
}

/**
 * Pure "Deep Merge" computation: merges `content` into a parsed
 * `existingContent` (or returns `content` unchanged when there is none),
 * without touching the filesystem. Shared by `generateJsonFile` and any
 * Adapter `write()` that needs identical merge semantics.
 */
export function computeMergedJson(existingContent: any | undefined, content: any): any {
    if (!isJsonObject(content)) {
      throw new Error('JSON content must be an object');
    }
    assertNoUnsafeMergeKeys(content);
    if (existingContent === undefined) return content;
    if (!isJsonObject(existingContent)) {
      throw new Error('Existing JSON content must be an object');
    }
    assertNoUnsafeMergeKeys(existingContent);
    return mergeObjects(existingContent, content);
}

/**
 * Replaces one owned top-level key while preserving every unrelated key.
 * In entries mode each supplied name owns its entire definition. This keeps
 * sibling entries intact without mixing stale fields into a changed entry.
 * Only the default replacement mode can delete the entire key.
 */
export function computeMergedJsonKey(
  existingContent: unknown,
  key: string,
  value: unknown,
  mode: 'replace' | 'entries' = 'replace',
): Record<string, unknown> {
  if (!isJsonObject(existingContent)) {
    throw new Error('Existing JSON content must be an object');
  }
  assertNoUnsafeMergeKeys(existingContent);
  assertNoUnsafeMergeKeys({ [key]: value });
  if (mode === 'entries') {
    const prior = existingContent[key] === undefined ? {} : existingContent[key];
    if (!isJsonObject(value) || !isJsonObject(prior)) {
      throw new Error('Expected a map of named entries');
    }
    return { ...existingContent, [key]: { ...prior, ...value } };
  }
  const next = { ...existingContent };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

/**
 * Generates a JSON file with "Deep Merge" strategy.
 */
export function generateJsonFile(filePath: string, content: any) {
    let finalContent = content;

    if (fs.existsSync(filePath)) {
        const existingRaw = fs.readFileSync(filePath, 'utf8');
        let existingContent: unknown;
        try {
            existingContent = JSON.parse(existingRaw);
        } catch {
            throw new Error('Existing JSON file is invalid and cannot be merged');
        }
        finalContent = computeMergedJson(existingContent, content);

        if (existingRaw.trim() === JSON.stringify(finalContent, null, 2).trim()) {
            return;
        }
    } else {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    fs.writeFileSync(filePath, JSON.stringify(finalContent, null, 2));
}
