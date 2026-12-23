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
      if (entry.name === 'SKILL.md') continue;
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
  root: BundleRoot = 'source',
): Promise<MergedConfig> {
  const contentPath = findAssetFile(skillDir, ['SKILL.md']);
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
): Promise<FrontmatterResult> {
  const contentPath = findAssetFile(sourceDir, fileNames);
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
): Promise<MergedConfig> {
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md', 'AGENTS.md']);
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
): Promise<MergedConfig> {
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md']);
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
): Promise<MergedConfig> {
  const meta = await readJsonIfExists(path.join(sourceDir, 'index.json'));
  const parsed = await loadSingleCapabilityFile(sourceDir, ['prompt.md', 'AGENTS.md']);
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
): Promise<MergedConfig> {
  const meta = await readJsonIfExists(path.join(sourceDir, 'index.json'));
  const promptPath = findAssetFile(sourceDir, ['prompt.md']);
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

export function findAssetFile(baseDir: string, fileNames: string[]): string | null {
  for (const fileName of fileNames) {
    const defaultFile = path.join(baseDir, fileName);
    if (assetStat(defaultFile)) return defaultFile;
  }

  return null;
}
