import path from 'path';
import fs from 'fs';
import { parseFrontmatter } from 'ai-jue-core';
import type { MergedConfig } from '../config';

type FrontmatterResult = {
  content: string;
  attributes: Record<string, any>;
};

type SupportFile =
  | string
  | {
      content: string;
      encoding: 'base64';
    };

/** Do not follow a link from a portable asset into machine-local data. */
export function assetStat(file: string): fs.Stats | undefined {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) throw new Error('Symbolic link in asset: ' + file);
  return stat;
}

export async function readJsonIfExists(filePath: string): Promise<any> {
  if (!assetStat(filePath)) return {};
  const content = await fs.promises.readFile(filePath, 'utf8');
  return JSON.parse(content);
}

function toPortableRelativePath(value: string): string {
  return value.split(path.sep).join('/');
}

function decodeSupportFile(content: Buffer): SupportFile {
  const utf8 = content.toString('utf8');
  if (Buffer.from(utf8, 'utf8').equals(content)) {
    return utf8;
  }
  return {
    content: content.toString('base64'),
    encoding: 'base64',
  };
}

// Only a standalone source reserves the package manifest and transport archive.
type BundleRoot = 'source' | 'skill';

async function loadAssetSubdir(
  dirPath: string,
  relativeDir = '',
  bundleRoot?: BundleRoot,
): Promise<Record<string, SupportFile>> {
  const result: Record<string, SupportFile> = {};
  if (!assetStat(dirPath)) return result;

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) throw new Error('Symbolic link in asset: ' + entry.name);
    // The three named directories are already read in parallel. Skip them before opening files.
    if (bundleRoot && entry.isDirectory() && ['references', 'scripts', 'assets'].includes(entry.name)) continue;
    if (bundleRoot && entry.isFile()) {
      if (/^SKILL(?:\.[^/]+)?\.md$/.test(entry.name)) continue;
      if (bundleRoot === 'source' && ['package.json', 'source.tgz'].includes(entry.name)) continue;
    }
    const filePath = path.join(dirPath, entry.name);
    const relativePath = path.join(relativeDir, entry.name);
    if (entry.isDirectory()) {
      Object.assign(result, await loadAssetSubdir(filePath, relativePath));
      continue;
    }
    if (entry.isFile()) {
      result[toPortableRelativePath(relativePath)] = decodeSupportFile(
        await fs.promises.readFile(filePath),
      );
    }
  }
  return result;
}

export async function loadAssetBundle(assetDir: string, root: BundleRoot = 'skill'): Promise<{
  references?: Record<string, SupportFile>;
  scripts?: Record<string, SupportFile>;
  assets?: Record<string, SupportFile>;
  files?: Record<string, SupportFile>;
}> {
  const [references, scripts, assets, files] = await Promise.all([
    loadAssetSubdir(path.join(assetDir, 'references')),
    loadAssetSubdir(path.join(assetDir, 'scripts')),
    loadAssetSubdir(path.join(assetDir, 'assets')),
    loadAssetSubdir(assetDir, '', root),
  ]);
  return {
    references: Object.keys(references).length > 0 ? references : undefined,
    scripts: Object.keys(scripts).length > 0 ? scripts : undefined,
    assets: Object.keys(assets).length > 0 ? assets : undefined,
    files: Object.keys(files).length > 0 ? files : undefined,
  };
}

export async function loadSkillFromDir(
  skillName: string,
  skillDir: string,
  userLanguage?: string,
  root: BundleRoot = 'source',
): Promise<MergedConfig> {
  const contentPath = findLocalizedFile(skillDir, ['SKILL.md'], userLanguage);
  if (!contentPath) {
    throw new Error(`skill Capability "${skillName}" is missing SKILL.md`);
  }
  const rawContent = await fs.promises.readFile(contentPath, 'utf8');
  const parsed = parseMarkdownWithFrontmatter(rawContent);
  return {
    skills: {
      [skillName]: {
        ...parsed.attributes,
        content: parsed.content,
        ...(await loadAssetBundle(skillDir, root)),
      },
    },
  };
}

async function loadSingleCapabilityFile(
  sourceDir: string,
  fileNames: string[],
  userLanguage?: string,
): Promise<FrontmatterResult> {
  const contentPath = findLocalizedFile(sourceDir, fileNames, userLanguage);
  if (!contentPath) {
    throw new Error(`Capability source is missing ${fileNames.join(' or ')}`);
  }
  const rawContent = await fs.promises.readFile(contentPath, 'utf8');
  return parseMarkdownWithFrontmatter(rawContent);
}

/** Load exactly one Rule Capability from a CapabilityRef source directory. */
export async function loadRuleFromDir(
  ruleName: string,
  sourceDir: string,
  userLanguage?: string,
): Promise<MergedConfig> {
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md', 'AGENTS.md'], userLanguage);
  return {
    rules: {
      [ruleName]: { ...parsed.attributes, content: parsed.content, prompt: parsed.content },
    },
  };
}

/** Load exactly one Command Capability from a CapabilityRef source directory. */
export async function loadCommandFromDir(
  commandName: string,
  sourceDir: string,
  userLanguage?: string,
): Promise<MergedConfig> {
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md'], userLanguage);
  return {
    commands: {
      [commandName]: { ...parsed.attributes, content: parsed.content, prompt: parsed.content },
    },
  };
}

/** Load exactly one Agent Capability from a CapabilityRef source directory. */
export async function loadAgentFromDir(
  agentName: string,
  sourceDir: string,
  userLanguage?: string,
): Promise<MergedConfig> {
  const meta = await readJsonIfExists(path.join(sourceDir, 'index.json'));
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md', 'AGENTS.md'], userLanguage);
  return {
    agents: {
      [agentName]: {
        ...meta,
        ...parsed.attributes,
        content: parsed.content,
        prompt: parsed.content,
      },
    },
  };
}

/** Load exactly one Hook Capability from a CapabilityRef source directory. */
export async function loadHookFromDir(
  hookName: string,
  sourceDir: string,
  userLanguage?: string,
): Promise<MergedConfig> {
  const meta = await readJsonIfExists(path.join(sourceDir, 'index.json'));
  const promptPath = findLocalizedFile(sourceDir, ['prompt.md'], userLanguage);
  if (promptPath) {
    const script = (await fs.promises.readFile(promptPath, 'utf8')).trim();
    return {
      hooks: {
        [hookName]: Object.keys(meta).length > 0 ? { ...meta, script } : script,
      },
    };
  }
  if (typeof meta.script === 'string' && meta.script.trim()) {
    return { hooks: { [hookName]: meta } };
  }
  throw new Error(`hook Capability "${hookName}" is missing prompt.md or a script in index.json`);
}

export function parseMarkdownWithFrontmatter(raw: string): FrontmatterResult {
  const { body, attributes } = parseFrontmatter(raw);
  return { content: body, attributes };
}

/** Default generated-content language documented in reference/project-config.md. */
export const DEFAULT_CONTENT_LANGUAGE = 'en';

/** Normalize an optional content language, falling back to English. */
export function resolveContentLanguage(language?: string): string {
  if (typeof language === 'string') {
    const trimmed = language.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return DEFAULT_CONTENT_LANGUAGE;
}

export function buildLocaleCandidates(language: string): string[] {
  if (/[\\/\0]/.test(language)) throw new Error('Invalid content language');
  const candidates = [language];
  const dashIndex = language.indexOf('-');
  if (dashIndex > 0) {
    const baseLang = language.slice(0, dashIndex);
    if (baseLang && !candidates.includes(baseLang)) {
      candidates.push(baseLang);
    }
  }
  return candidates;
}

export function findLocalizedFile(baseDir: string, fileNames: string[], userLanguage?: string): string | null {
  const candidateLocales = buildLocaleCandidates(resolveContentLanguage(userLanguage));
  for (const locale of candidateLocales) {
    for (const fileName of fileNames) {
      const parsed = path.parse(fileName);
      const localized = path.join(baseDir, `${parsed.name}.${locale}${parsed.ext}`);
      if (assetStat(localized)) return localized;
    }
  }

  for (const fileName of fileNames) {
    const defaultFile = path.join(baseDir, fileName);
    if (assetStat(defaultFile)) return defaultFile;
  }

  return null;
}
