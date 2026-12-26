import { AsyncLocalStorage } from 'node:async_hooks';
import { isDeepStrictEqual } from 'node:util';
import fs from 'fs';
import path from 'path';
import * as yaml from 'js-yaml';
import { computeManagedMarkdown, computeMergedJson, computeMergedJsonKey, stripManagedBlocksPreservingText } from './merge-strategies';
import { equivalentMarkdown, parseFrontmatter } from './frontmatter';
import { hashArtifactContent, type ArtifactChange, type ArtifactScope } from './artifact-change';
import { resolveSupportFilePath } from './file-io';

/**
 * One Canonical Capability's native shape, read and write symmetric by
 * construction: both directions are derived from the same declared shape
 * instead of being two hand-maintained functions that merely happen to be
 * inverses. This is Adapter-internal composition tooling, not a new public
 * concept — Adapters declare a `Record<capabilityKey, CapabilityMapping>`
 * table and drive it through `readCapabilities`/`writeCapabilities`.
 */
export interface CapabilityMapping<T = unknown> {
  read(root: string): T | undefined;
  write(root: string, value: T, target: string, scope?: ArtifactScope): ArtifactChange[];
}

/** Runs every mapping's `read` and assembles the non-empty results into one object. */
export function readCapabilities(
  mappings: Record<string, CapabilityMapping>,
  root: string,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, mapping] of Object.entries(mappings)) {
    const value = mapping.read(root);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

/** Runs every mapping's `write` for the Capability keys present on `canonical` and concatenates the changes. */
export function writeCapabilities(
  mappings: Record<string, CapabilityMapping>,
  canonical: Record<string, unknown>,
  root: string,
  target: string,
  scope: ArtifactScope = 'project',
): ArtifactChange[] {
  const changes: ArtifactChange[] = [];
  for (const [key, mapping] of Object.entries(mappings)) {
    if (canonical[key] === undefined) continue;
    changes.push(...mapping.write(root, canonical[key], target, scope));
  }
  return changes;
}

function relativePortablePath(root: string, absolutePath: string): string {
  return path.relative(root, absolutePath).split(path.sep).join('/');
}

// A mapping can run inside a composed writer. Scope observations to this write,
// including awaits, without changing the Adapter's existing change array.
type OutputObserver = (file: string, keys: string[], expected: string | undefined) => void;
const preservedFiles = new AsyncLocalStorage<{
  keep: (file: string, bytes: string | Buffer) => void;
  output?: OutputObserver;
}>();

/** Workspace hosts observe requested fields even when no Artifact change is necessary.
 * Standalone builders keep their explicit directory replacement semantics. */
export function withPreservedFiles<T>(
  keep: (file: string, bytes: string | Buffer) => void, write: () => T, output?: OutputObserver,
): T {
  return preservedFiles.run({ keep, output }, write);
}

function unchanged(file: string, bytes: string | Buffer | undefined): null {
  if (bytes !== undefined) preservedFiles.getStore()?.keep(file, bytes);
  return null;
}

function buildFullOwnershipTextChange(
  target: string,
  root: string,
  absolutePath: string,
  newContent: string,
  scope: ArtifactScope,
  equivalent?: (a: string, b: string) => boolean,
): ArtifactChange | null {
  const exists = fs.existsSync(absolutePath);
  const existingContent = exists ? fs.readFileSync(absolutePath, 'utf8') : undefined;
  if (existingContent === newContent || (existingContent !== undefined && equivalent?.(existingContent, newContent)))
    return unchanged(absolutePath, existingContent);
  return {
    target,
    kind: exists ? 'update' : 'create',
    ownership: 'full',
    scope,
    path: relativePortablePath(root, absolutePath),
    beforeHash: exists ? hashArtifactContent(existingContent!) : null,
    afterHash: hashArtifactContent(newContent),
    content: newContent,
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
  };
}

function buildFullOwnershipBinaryChange(
  target: string,
  root: string,
  absolutePath: string,
  newContent: Buffer,
  scope: ArtifactScope,
): ArtifactChange | null {
  const exists = fs.existsSync(absolutePath);
  const existingContent = exists ? fs.readFileSync(absolutePath) : undefined;
  if (existingContent && existingContent.equals(newContent)) return unchanged(absolutePath, existingContent);
  return {
    target,
    kind: exists ? 'update' : 'create',
    ownership: 'full',
    scope,
    path: relativePortablePath(root, absolutePath),
    beforeHash: exists ? hashArtifactContent(existingContent!) : null,
    afterHash: hashArtifactContent(newContent),
    content: { content: newContent.toString('base64'), encoding: 'base64' },
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
  };
}

function buildManagedMarkdownArtifactChange(
  target: string,
  root: string,
  absolutePath: string,
  content: string,
  scope: ArtifactScope,
): ArtifactChange | null {
  const exists = fs.existsSync(absolutePath);
  const existingContent = exists ? fs.readFileSync(absolutePath, 'utf8') : undefined;
  // Empty means reconcile a previously managed file. Never create an empty file or block.
  const finalContent = content === ''
    ? stripManagedBlocksPreservingText(existingContent ?? '')
    : computeManagedMarkdown(existingContent, content);
  if ((existingContent ?? '').trim() === finalContent.trim()) return unchanged(absolutePath, existingContent);
  return {
    target,
    kind: exists ? 'update' : 'create',
    ownership: 'managed-block',
    scope,
    path: relativePortablePath(root, absolutePath),
    beforeHash: exists ? hashArtifactContent(existingContent!) : null,
    afterHash: hashArtifactContent(finalContent),
    content: finalContent,
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
  };
}

function buildMergedJsonArtifactChange(
  target: string,
  root: string,
  absolutePath: string,
  content: unknown,
  scope: ArtifactScope,
  replaceKey?: string,
  keyMode?: 'replace' | 'entries',
): ArtifactChange | null {
  const exists = fs.existsSync(absolutePath);
  let existingRaw: string | undefined;
  let existingParsed: unknown;
  if (exists) {
    existingRaw = fs.readFileSync(absolutePath, 'utf8');
    try {
      existingParsed = JSON.parse(existingRaw);
    } catch {
      throw new Error('Existing JSON file is invalid and cannot be merged');
    }
  }
  if (
    replaceKey === undefined &&
    content &&
    typeof content === 'object' &&
    !Array.isArray(content) &&
    Object.keys(content as Record<string, unknown>).length === 0
  ) {
    return null;
  }
  const finalContent = replaceKey !== undefined
    ? computeMergedJsonKey(existingParsed === undefined ? {} : existingParsed, replaceKey, content, keyMode)
    : computeMergedJson(existingParsed, content);
  const observe = preservedFiles.getStore()?.output;
  if (observe) {
    if (replaceKey !== undefined && keyMode === 'entries') {
      for (const [name, value] of Object.entries(content as Record<string, unknown>))
        observe(absolutePath, [replaceKey, name], JSON.stringify(value));
    } else {
      for (const key of replaceKey === undefined ? Object.keys(content as object) : [replaceKey])
        observe(absolutePath, [key], JSON.stringify((finalContent as Record<string, unknown>)[key]));
    }
  }
  if ((observe || keyMode === 'entries') && isDeepStrictEqual(existingParsed, finalContent)) return null;
  const finalRaw = JSON.stringify(finalContent, null, 2);
  if (existingRaw !== undefined && existingRaw.trim() === finalRaw.trim()) return null;
  return {
    target,
    kind: exists ? 'update' : 'create',
    ownership: 'merged-keys',
    scope,
    path: relativePortablePath(root, absolutePath),
    beforeHash: existingRaw !== undefined ? hashArtifactContent(existingRaw) : null,
    afterHash: hashArtifactContent(finalRaw),
    content: finalRaw,
    ...(replaceKey !== undefined
      ? { ownedKeys: [replaceKey] }
      : content && typeof content === 'object' && !Array.isArray(content)
        ? { ownedKeys: Object.keys(content as Record<string, unknown>) }
        : {}),
    risk: 'low',
    requiresApproval: false,
    atomicState: 'planned',
  };
}

interface FrontmatterAsset {
  content: string;
  attributes: Record<string, any>;
}

function parseFrontmatterFile(filePath: string): FrontmatterAsset {
  const { body, attributes } = parseFrontmatter(fs.readFileSync(filePath, 'utf8'));
  return { content: body.trim(), attributes };
}

function renderFrontmatterFile(attributes: Record<string, any>, body: string): string {
  if (Object.keys(attributes).length === 0) return body;
  const frontmatterText = yaml.dump(attributes, { lineWidth: -1, noRefs: true }).trim();
  return `---\n${frontmatterText}\n---\n\n${body.trim()}`;
}

function renameKeys(
  entry: Record<string, any>,
  renames: Record<string, string>,
  direction: 'toCanonical' | 'toNative',
): Record<string, any> {
  const result = { ...entry };
  for (const [canonicalKey, nativeKey] of Object.entries(renames)) {
    const [from, to] = direction === 'toCanonical' ? [nativeKey, canonicalKey] : [canonicalKey, nativeKey];
    if (from in result) {
      result[to] = result[from];
      if (from !== to) delete result[from];
    }
  }
  return result;
}

function sortedDirEntries(dirPath: string): fs.Dirent[] {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Ensures a capability item name (skill, rule, command, agent) is a single
 * path segment before joining it onto a capability directory, preventing
 * names like `../commands/evil`, `a/b`, `.`, `..`, or `""` from escaping the
 * capability's directory.
 */
export function assertCapabilityItemName(name: string): void {
  if (
    typeof name !== 'string' ||
    name.length === 0 ||
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\\') ||
    name.includes('\0')
  ) {
    throw new Error(`Capability item name must be a single path segment: "${name}"`);
  }
}

/** A flat target and its ownership receipts must use the same bundle key. */
export function flatSkillItems<T>(skills: Record<string, T>): Record<string, T> {
  const items: Record<string, T> = Object.create(null);
  for (const [id, skill] of Object.entries(skills)) {
    const parts = id.split('/');
    if (parts.length > 2) throw new Error(`Invalid skill name: ${id}`);
    parts.forEach(assertCapabilityItemName);
    const name = parts[parts.length - 1];
    if (name in items) throw new Error(`Multiple source assets map to skill: ${name}`);
    items[name] = skill;
  }
  return items;
}

/**
 * One flat `<name>.md` file per item (frontmatter + body), e.g. Claude
 * Code's `rules/`, `commands/`, `agents/`. `fieldRenames` maps a Canonical
 * field name to its native frontmatter key (e.g. `{ globs: 'paths' }`);
 * applied in both directions so read and write stay each other's inverse.
 */
export function flatMarkdownDirectory(options: {
  dirPath: (root: string) => string;
  fieldRenames?: Record<string, string>;
}): CapabilityMapping<Record<string, any>> {
  return {
    read(root) {
      const dirPath = options.dirPath(root);
      const result: Record<string, any> = {};
      for (const entry of sortedDirEntries(dirPath)) {
        if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
        const name = entry.name.slice(0, -3);
        const { content, attributes } = parseFrontmatterFile(path.join(dirPath, entry.name));
        const canonicalAttributes = options.fieldRenames
          ? renameKeys(attributes, options.fieldRenames, 'toCanonical')
          : attributes;
        result[name] = { ...canonicalAttributes, content, prompt: content };
      }
      return Object.keys(result).length > 0 ? result : undefined;
    },
    write(root, value, target, scope = 'project') {
      const dirPath = options.dirPath(root);
      const changes: ArtifactChange[] = [];
      const declaredNames = new Set(Object.keys(value));
      for (const name of declaredNames) {
        assertCapabilityItemName(name);
      }
      for (const name of preservedFiles.getStore()?.output ? [] : Object.keys(this.read(root) ?? {})) {
        if (declaredNames.has(name)) continue;
        // `read()` only returns direct `.md` children. Filesystem names such
        // as `.md` are safe to remove even though they are invalid Canonical
        // declaration names, so do not re-apply the input-name validator.
        const absolute = path.join(dirPath, `${name}.md`);
        changes.push({
          target,
          kind: 'delete',
          ownership: 'full',
          scope,
          path: relativePortablePath(root, absolute),
          beforeHash: hashArtifactContent(fs.readFileSync(absolute)),
          afterHash: null,
          risk: 'low',
          requiresApproval: false,
          atomicState: 'planned',
        });
      }
      for (const [name, rawEntry] of Object.entries(value)) {
        const { content, prompt, ...rest } = rawEntry as Record<string, any>;
        const nativeAttributes = options.fieldRenames
          ? renameKeys(rest, options.fieldRenames, 'toNative')
          : rest;
        const body = String(content ?? prompt ?? '').trim();
        const rendered = renderFrontmatterFile(nativeAttributes, body);
        const file = path.join(dirPath, `${name}.md`);
        preservedFiles.getStore()?.output?.(file, [], rendered);
        const change = buildFullOwnershipTextChange(target, root, file, rendered, scope);
        if (change) changes.push(change);
      }
      return changes;
    },
  };
}

export type SupportFileBundle = Record<string, string | { content: string; encoding: 'utf8' | 'base64' }>;

function bufferForSupportFile(file: string | { content: string; encoding: 'utf8' | 'base64' }): Buffer {
  return typeof file === 'string' ? Buffer.from(file, 'utf8') : Buffer.from(file.content, file.encoding);
}

function supportFileForBuffer(content: Buffer): SupportFileBundle[string] {
  const utf8 = content.toString('utf8');
  return Buffer.from(utf8, 'utf8').equals(content)
    ? utf8
    : { content: content.toString('base64'), encoding: 'base64' };
}

function readSupportFileBundle(
  baseDir: string,
  excludedTopLevel: ReadonlySet<string> = new Set(),
): SupportFileBundle {
  const files: SupportFileBundle = {};
  const visit = (dir: string, relativeDir = ''): void => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!relativeDir && excludedTopLevel.has(entry.name)) continue;
      const absolute = path.join(dir, entry.name);
      const relative = path.join(relativeDir, entry.name);
      if (entry.isDirectory()) visit(absolute, relative);
      if (entry.isFile()) {
        files[relative.split(path.sep).join('/')] = supportFileForBuffer(
          fs.readFileSync(absolute),
        );
      }
    }
  };
  visit(baseDir);
  return files;
}

/**
 * One directory per item, containing a main frontmatter file plus optional
 * attachment bundles, e.g. Claude Code's `skills/<name>/SKILL.md` with
 * `references/`/`scripts/`/`assets/`.
 */
export function directoryPerItem(options: {
  dirPath: (root: string) => string;
  mainFileName: string;
  bundleKeys?: string[];
}): CapabilityMapping<Record<string, any>> {
  const bundleKeys = options.bundleKeys ?? [];
  return {
    read(root) {
      const dirPath = options.dirPath(root);
      const result: Record<string, any> = {};
      for (const entry of sortedDirEntries(dirPath)) {
        if (!entry.isDirectory()) continue;
        const mainFilePath = path.join(dirPath, entry.name, options.mainFileName);
        if (!fs.existsSync(mainFilePath)) continue;
        const { content, attributes } = parseFrontmatterFile(mainFilePath);
        const bundles: Record<string, SupportFileBundle> = {};
        for (const bundleKey of bundleKeys) {
          const isRootBundle = bundleKey === 'files';
          const files = readSupportFileBundle(
            isRootBundle
              ? path.join(dirPath, entry.name)
              : path.join(dirPath, entry.name, bundleKey),
            isRootBundle
              ? new Set([options.mainFileName, ...bundleKeys.filter((key) => key !== 'files')])
              : new Set(),
          );
          if (Object.keys(files).length > 0) bundles[bundleKey] = files;
        }
        result[entry.name] = { ...attributes, content, prompt: content, ...bundles };
      }
      return Object.keys(result).length > 0 ? result : undefined;
    },
    write(root, value, target, scope = 'project') {
      const dirPath = options.dirPath(root);
      const changes: ArtifactChange[] = [];
      // A directory entry proves discoverability only. Deletion requires a
      // separately authorized baseline, never a scan of undeclared siblings.
      for (const name of Object.keys(value)) assertCapabilityItemName(name);
      for (const [name, rawEntry] of Object.entries(value)) {
        const itemDir = path.join(dirPath, name);
        const { content, prompt, ...rest } = rawEntry as Record<string, any>;
        const bundles: Record<string, SupportFileBundle | undefined> = {};
        for (const bundleKey of bundleKeys) {
          bundles[bundleKey] = rest[bundleKey];
          delete rest[bundleKey];
        }
        const body = String(content ?? prompt ?? '').trim();
        const rendered = renderFrontmatterFile(rest, body);
        const change = buildFullOwnershipTextChange(
          target,
          root,
          path.join(itemDir, options.mainFileName),
          rendered,
          scope,
          equivalentMarkdown,
        );
        if (change) changes.push(change);
        for (const [bundleKey, files] of Object.entries(bundles)) {
          const bundleDir = bundleKey === 'files' ? itemDir : path.join(itemDir, bundleKey);
          for (const [relativePath, file] of Object.entries(files ?? {})) {
            const safePath = resolveSupportFilePath(bundleDir, relativePath);
            const bundleChange = buildFullOwnershipBinaryChange(
              target,
              root,
              safePath,
              bufferForSupportFile(file),
              scope,
            );
            if (bundleChange) changes.push(bundleChange);
          }
        }
      }
      return changes;
    },
  };
}

/**
 * A single file whose content Jue owns via the `AI-JUE:START/END` managed
 * block, e.g. Claude Code's root `CLAUDE.md` (`context.global`).
 */
export function managedMarkdownFile(options: {
  filePath: (root: string) => string;
}): CapabilityMapping<string> {
  return {
    read(root) {
      const filePath = options.filePath(root);
      if (!fs.existsSync(filePath)) return undefined;
      return fs.readFileSync(filePath, 'utf8');
    },
    write(root, value, target, scope = 'project') {
      const filePath = options.filePath(root);
      const change = buildManagedMarkdownArtifactChange(target, root, filePath, value, scope);
      return change ? [change] : [];
    },
  };
}

/**
 * A JSON file where Jue replaces or removes one owned `key`, or deep-merges
 * the whole document when no key is given. With a key, Jue preserves
 * unrelated top-level keys. `toCanonical`/
 * `toNative` convert between the native JSON shape and the Canonical value —
 * this is where an Adapter's target-specific shape knowledge lives, not in
 * the generic engine.
 */
export function mergedJsonFile<T>(options: {
  filePath: (root: string) => string;
  key?: string;
  /** Shared maps may own individual entries rather than the entire key. */
  keyMode?: 'replace' | 'entries';
  /** Native envelope whose named values are complete units during workspace updates. */
  entryKey?: string;
  toCanonical?: (native: any) => T | undefined;
  toNative?: (canonical: T) => any;
}): CapabilityMapping<T> {
  return {
    read(root) {
      const filePath = options.filePath(root);
      if (!fs.existsSync(filePath)) return undefined;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const native = options.key ? parsed[options.key] : parsed;
      if (native === undefined) return undefined;
      return options.toCanonical ? options.toCanonical(native) : (native as T);
    },
    write(root, value, target, scope = 'project') {
      const filePath = options.filePath(root);
      const native = options.toNative ? options.toNative(value) : value;
      if (options.entryKey && native !== undefined && preservedFiles.getStore()?.output) {
        const key = options.entryKey;
        if (!native || Object.keys(native).length !== 1 || !Object.prototype.hasOwnProperty.call(native, key))
          throw new Error('Expected one named map in the native JSON envelope');
        const change = buildMergedJsonArtifactChange(target, root, filePath, native[key], scope, key, 'entries');
        return change ? [change] : [];
      }
      if (options.key) {
        if (native === undefined && !fs.existsSync(filePath)) return [];
        const change = buildMergedJsonArtifactChange(
          target,
          root,
          filePath,
          native,
          scope,
          options.key,
          options.keyMode,
        );
        return change ? [change] : [];
      }
      if (native === undefined) return [];
      const change = buildMergedJsonArtifactChange(target, root, filePath, native, scope);
      return change ? [change] : [];
    },
  };
}
