import path from 'path';
import fs from 'fs';
import { MergedConfig } from './config';
import { mergeConfigWithLayeredContext } from './merge';
import { loadCapabilityRefs, mergeCapabilityLocks } from './capability-source';
import type {
  CapabilitySourceOptions,
  LoadedCapabilities,
} from './capability-source';
import { mergeCapabilityExtensions } from './capability-source/contracts';
import { resolvePackageManifest } from './package-resolver';
import { normalizePresetPackageName } from './preset-name';
import {
  DEFAULT_CONTENT_LANGUAGE,
  buildLocaleCandidates,
  findLocalizedFile,
  loadAgentFromDir,
  loadAssetBundle,
  loadCommandFromDir,
  loadHookFromDir,
  loadRuleFromDir,
  loadSkillFromDir,
  parseMarkdownWithFrontmatter,
  readJsonIfExists,
  resolveContentLanguage,
} from './capability-source/builtin-loaders';

export {
  DEFAULT_CONTENT_LANGUAGE,
  resolveContentLanguage,
  loadAgentFromDir,
  loadCommandFromDir,
  loadHookFromDir,
  loadRuleFromDir,
  loadSkillFromDir,
};

type FlatMarkdownEntry = {
  assetName: string;
  entry: fs.Dirent;
};

function selectFlatMarkdownEntries(
  entries: fs.Dirent[],
  userLanguage?: string,
): FlatMarkdownEntry[] {
  const candidateLocales = buildLocaleCandidates(resolveContentLanguage(userLanguage));
  const markdownFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md'));
  const fileNames = new Set(markdownFiles.map((entry) => entry.name));
  const selected = new Map<string, fs.Dirent>();
  const selectedPriority = new Map<string, number>();

  for (const entry of markdownFiles) {
    const stem = entry.name.slice(0, -3);
    const localeSeparator = stem.lastIndexOf('.');
    if (localeSeparator > 0) {
      const baseName = stem.slice(0, localeSeparator);
      const locale = stem.slice(localeSeparator + 1);
      if (fileNames.has(`${baseName}.md`)) {
        const priority = candidateLocales.indexOf(locale);
        if (priority !== -1) {
          const prev = selectedPriority.get(baseName);
          if (prev === undefined || priority < prev) {
            selected.set(baseName, entry);
            selectedPriority.set(baseName, priority);
          }
        }
        continue;
      }
    }
    if (!selected.has(stem)) selected.set(stem, entry);
  }

  return [...selected].map(([assetName, entry]) => ({ assetName, entry }));
}

function assertNoDualModeConflicts(
  section: string,
  flatEntries: FlatMarkdownEntry[],
  entries: fs.Dirent[],
): void {
  const directoryNames = new Set(
    entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
  );
  for (const { assetName } of flatEntries) {
    if (directoryNames.has(assetName)) {
      throw new Error(
        `${section}.${assetName} is defined in both flat-file and directory mode`,
      );
    }
  }
}

function selectDualModeEntries(
  section: string,
  entries: fs.Dirent[],
  userLanguage?: string,
): FlatMarkdownEntry[] {
  const flatEntries = selectFlatMarkdownEntries(entries, userLanguage);
  assertNoDualModeConflicts(section, flatEntries, entries);
  return [
    ...flatEntries,
    ...entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({ entry, assetName: entry.name })),
  ];
}

async function loadNamedAssetDir(
  config: MergedConfig,
  dirPath: string,
  section: string,
  preferredFiles: string[],
  userLanguage?: string,
  selected?: ReadonlySet<string>,
): Promise<void> {
  if (!fs.existsSync(dirPath)) return;
  if (!config[section]) config[section] = {};

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries(section, entries, userLanguage);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName }) => {
      if (selected?.size && !selected.has(assetName)) return;
      // 1. Flat file capability: <section>/<name>.md
      if (entry.isFile()) {
        const rawContent = await fs.promises.readFile(path.join(dirPath, entry.name), 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawContent);
        config[section][assetName] = {
          ...parsed.attributes,
          content: parsed.content,
        };
        return;
      }

      // 2. Directory capability: <section>/<name>/...
      if (entry.isDirectory()) {
        const assetDir = path.join(dirPath, assetName);
        const contentPath = findLocalizedFile(assetDir, preferredFiles, userLanguage);
        if (!contentPath) return;

        const rawContent = await fs.promises.readFile(contentPath, 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawContent);
        
        // Agent Skills have a cross-agent attachment contract. Other
        // capability types remain single-body assets unless promoted later.
        const bundle = section === 'skills'
          ? await loadAssetBundle(assetDir)
          : {};

        config[section][assetName] = { 
          ...parsed.attributes, 
          content: parsed.content,
          ...bundle,
        };
      }
    }),
  );
}

async function loadCommands(config: MergedConfig, dirPath: string, userLanguage?: string): Promise<void> {
  if (!fs.existsSync(dirPath)) return;
  const commands = (config.commands ??= {});

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries('commands', entries, userLanguage);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName: commandName }) => {
      // 1. Flat file command: commands/<name>.md
      if (entry.isFile()) {
        const rawPrompt = await fs.promises.readFile(path.join(dirPath, entry.name), 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawPrompt);
        commands[commandName] = {
          ...parsed.attributes,
          prompt: parsed.content,
          content: parsed.content,
        };
        return;
      }

      // 2. Directory command: commands/<name>/prompt.md
      if (entry.isDirectory()) {
        const commandDir = path.join(dirPath, commandName);
        const promptPath = findLocalizedFile(commandDir, ['prompt.md'], userLanguage);
        if (!promptPath) return;

        const rawPrompt = await fs.promises.readFile(promptPath, 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawPrompt);
        commands[commandName] = {
          ...parsed.attributes,
          prompt: parsed.content,
          content: parsed.content,
        };
      }
    }),
  );
}

async function loadAgents(config: MergedConfig, dirPath: string, userLanguage?: string): Promise<void> {
  if (!fs.existsSync(dirPath)) return;
  const agents = (config.agents ??= {});

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries('agents', entries, userLanguage);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName: agentName }) => {
      // 1. Flat file agent: agents/<name>.md
      if (entry.isFile()) {
        const rawPrompt = await fs.promises.readFile(path.join(dirPath, entry.name), 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawPrompt);
        agents[agentName] = {
          ...parsed.attributes,
          prompt: parsed.content,
          content: parsed.content,
        };
        return;
      }

      // 2. Directory agent: agents/<name>/prompt.md
      if (entry.isDirectory()) {
        const agentDir = path.join(dirPath, agentName);
        const meta = await readJsonIfExists(path.join(agentDir, 'index.json'));
        const promptPath = findLocalizedFile(agentDir, ['prompt.md', 'AGENTS.md'], userLanguage);
        if (!promptPath) return;

        const rawPrompt = await fs.promises.readFile(promptPath, 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawPrompt);
        agents[agentName] = {
          ...meta,
          ...parsed.attributes,
          prompt: parsed.content,
          content: parsed.content,
        };
      }
    }),
  );
}

async function loadHooks(config: MergedConfig, dirPath: string, userLanguage?: string): Promise<void> {
  if (!fs.existsSync(dirPath)) return;
  const hooks = (config.hooks ??= {});

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries('hooks', entries, userLanguage);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName: hookName }) => {
      // 1. Flat file hook: hooks/<name>.md
      if (entry.isFile()) {
        const rawContent = await fs.promises.readFile(path.join(dirPath, entry.name), 'utf8');
        const parsed = parseMarkdownWithFrontmatter(rawContent);
        const script = parsed.content.trim();
        hooks[hookName] = Object.keys(parsed.attributes).length > 0
          ? { ...parsed.attributes, script }
          : script;
        return;
      }

      // 2. Directory hook: hooks/<name>/prompt.md
      if (entry.isDirectory()) {
        const hookDir = path.join(dirPath, hookName);
        const meta = await readJsonIfExists(path.join(hookDir, 'index.json'));
        const promptPath = findLocalizedFile(hookDir, ['prompt.md'], userLanguage);

        if (promptPath) {
          const script = (await fs.promises.readFile(promptPath, 'utf8')).trim();
          hooks[hookName] = Object.keys(meta).length > 0
            ? { ...meta, script }
            : script;
          return;
        }

        if (Array.isArray(meta) || typeof meta === 'string') {
          hooks[hookName] = meta;
        } else if (typeof meta.script === 'string' && meta.script.trim()) {
          hooks[hookName] = meta;
        }
      }
    }),
  );
}

async function loadToolConfigs(config: MergedConfig, toolsDir: string): Promise<void> {
  if (!fs.existsSync(toolsDir)) return;
  const tools = (config.tools ??= {});

  const entries = await fs.promises.readdir(toolsDir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry) => {
        const toolName = entry.name;
        const toolDir = path.join(toolsDir, toolName);
        const configPath = path.join(toolDir, 'config.json');
        if (!fs.existsSync(configPath)) return;
        tools[toolName] = await readJsonIfExists(configPath);
      }),
  );
}

async function loadMcpConfig(config: MergedConfig, dirPath: string): Promise<void> {
  const mcpPath = path.join(dirPath, 'mcp.json');
  if (!fs.existsSync(mcpPath)) return;
  config.mcp = await readJsonIfExists(mcpPath);
}

export async function loadAssetsFromDir(dirPath: string, userLanguage?: string, selected?: ReadonlySet<string>): Promise<MergedConfig> {
  const config: MergedConfig = {};

  if (selected) {
    await loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], userLanguage, selected);
    return config;
  }
  if (!config.context) config.context = {};

  const topLevelAgentsFile = findLocalizedFile(dirPath, ['AGENTS.md'], userLanguage);
  if (topLevelAgentsFile) {
    config.context.global = await fs.promises.readFile(topLevelAgentsFile, 'utf8');
  }

  await Promise.all([
    loadNamedAssetDir(config, path.join(dirPath, 'rules'), 'rules', ['prompt.md', 'AGENTS.md'], userLanguage),
    loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], userLanguage),
    loadAgents(config, path.join(dirPath, 'agents'), userLanguage),
    loadCommands(config, path.join(dirPath, 'commands'), userLanguage),
    loadHooks(config, path.join(dirPath, 'hooks'), userLanguage),
    loadToolConfigs(config, path.join(dirPath, 'tools')),
    loadMcpConfig(config, dirPath),
  ]);

  return config;
}

export async function loadPreset(
  presetName: string,
  userLanguage?: string,
  sourceOptions: CapabilitySourceOptions = {},
): Promise<MergedConfig> {
  if (!presetName) return {};
  return (await loadPresetWithLock(presetName, userLanguage, sourceOptions)).config;
}

export async function loadPresetWithLock(
  presetName: string,
  userLanguage?: string,
  sourceOptions: CapabilitySourceOptions = {},
): Promise<LoadedCapabilities> {
  if (!presetName) {
    return { config: {}, lock: { version: 1, capabilities: {} } };
  }
  return loadPresetRecursive(presetName, userLanguage, [], sourceOptions);
}

function extractNestedPresets(packageJson: any): string[] {
  const candidate =
    packageJson?.ai?.presets ?? packageJson?.jue?.presets;
  if (!Array.isArray(candidate)) return [];
  return candidate
    .map((item: unknown) => String(item).trim())
    .filter(Boolean);
}

function extractCapabilityRefs(packageJson: any): unknown {
  return packageJson?.ai?.capabilities ?? packageJson?.jue?.capabilities;
}

async function loadPresetRecursive(
  presetName: string,
  userLanguage: string | undefined,
  resolvingStack: string[],
  sourceOptions: CapabilitySourceOptions,
  parentPresetPath?: string,
): Promise<LoadedCapabilities> {
  const packageName = normalizePresetPackageName(presetName);

  if (resolvingStack.includes(packageName)) {
    const cyclePath = [...resolvingStack, packageName].join(' -> ');
    throw new Error(`Preset dependency cycle detected: ${cyclePath}`);
  }

  const nextStack = [...resolvingStack, packageName];

  // Resolve nested assets from their owner before the configured asset repository and CLI.
  const { packageDir: presetPath, manifest: packageJson } = resolvePackageManifest(
    packageName,
    [parentPresetPath, sourceOptions.baseDir, process.cwd(), __dirname].filter(
      (entry): entry is string => Boolean(entry),
    ),
  );
  const nestedPresets = extractNestedPresets(packageJson);
  const capabilityRefs = extractCapabilityRefs(packageJson);

  let mergedConfig: MergedConfig = {};
  let mergedExtensions: Record<string, Record<string, unknown>> | undefined;
  const locks: LoadedCapabilities['lock'][] = [];

  for (const nestedPresetName of nestedPresets) {
    const nestedPreset = await loadPresetRecursive(
      nestedPresetName,
      userLanguage,
      nextStack,
      sourceOptions,
      presetPath,
    );
    mergedConfig = mergeConfigWithLayeredContext(mergedConfig, nestedPreset.config);
    const nestedExtensions = mergeCapabilityExtensions(
      mergedExtensions,
      nestedPreset.extensions,
      sourceOptions.registry,
    );
    mergedExtensions = nestedExtensions;
    locks.push(nestedPreset.lock);
  }

  const capabilityResult = await loadCapabilityRefs(
    capabilityRefs,
    presetPath,
    userLanguage,
    sourceOptions,
  );
  mergedConfig = mergeConfigWithLayeredContext(
    mergedConfig,
    capabilityResult.config,
  );
  mergedExtensions = mergeCapabilityExtensions(
    mergedExtensions,
    capabilityResult.extensions,
    sourceOptions.registry,
  );
  locks.push(capabilityResult.lock);

  const selfConfig = await loadAssetsFromDir(presetPath, userLanguage, sourceOptions.selectedSkills);
  return {
    config: mergeConfigWithLayeredContext(mergedConfig, selfConfig),
    ...(mergedExtensions ? { extensions: mergedExtensions } : {}),
    lock: mergeCapabilityLocks(...locks),
  };
}
