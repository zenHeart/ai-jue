import { lockedPackages } from './frozen';
import path from 'path';
import fs from 'fs';
import { ConfigError, McpSourceSchema, type MergedConfig, PresetMetadataSchema } from './config';
import { t } from './i18n';
import { mergeConfigWithLayeredContext } from './merge';
import { loadCapabilityRefs } from './capability-source';
import type {
  CapabilitySourceOptions,
  LoadedCapabilities,
} from './capability-source';
import { mergeCapabilityExtensions } from './capability-source/contracts';
import { resolvePackageManifest } from './package-resolver';
import { normalizePresetPackageName } from './preset-name';
import {
  assetStat,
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

type AssetEntry = Pick<fs.Dirent, 'name' | 'isFile' | 'isDirectory'>;

/** A single-skill receive must not enumerate an entire shared source directory. */
function selectedEntries(root: string, names: ReadonlySet<string>, language?: string): AssetEntry[] {
  const locales = buildLocaleCandidates(resolveContentLanguage(language));
  const candidates = new Set<string>();
  for (const name of names) {
    if (!name || name === '.' || name === '..' || /[\\/\0:]/.test(name))
      throw new Error('Invalid selected skill name');
    candidates.add(name);
    candidates.add(name + '.md');
    for (const locale of locales) candidates.add(name + '.' + locale + '.md');
    // A dotted stem is a translation only when its unsuffixed file exists.
    const dot = name.lastIndexOf('.');
    if (dot > 0) candidates.add(name.slice(0, dot) + '.md');
  }
  const entries: AssetEntry[] = [];
  for (const name of candidates) {
    const stat = assetStat(path.join(root, name));
    if (stat) entries.push({ name, isFile: () => stat.isFile(), isDirectory: () => stat.isDirectory() });
  }
  return entries;
}

type FlatMarkdownEntry = {
  assetName: string;
  entry: AssetEntry;
};

function selectFlatMarkdownEntries(
  entries: AssetEntry[],
  userLanguage?: string,
): FlatMarkdownEntry[] {
  const candidateLocales = buildLocaleCandidates(resolveContentLanguage(userLanguage));
  const markdownFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md'));
  const fileNames = new Set(markdownFiles.map((entry) => entry.name));
  const selected = new Map<string, AssetEntry>();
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
  entries: AssetEntry[],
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
  entries: AssetEntry[],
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

interface ProjectInputs {
  generated(file: string): boolean;
  authored(section: string, name: string, body: string): void;
}

async function loadNamedAssetDir(
  config: MergedConfig,
  dirPath: string,
  section: string,
  preferredFiles: string[],
  userLanguage?: string,
  selected?: ReadonlySet<string>,
  inputs?: ProjectInputs,
): Promise<void> {
  if (!assetStat(dirPath)) return;

  const entries = selected?.size
    ? selectedEntries(dirPath, selected, userLanguage)
    : await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries(section, entries, userLanguage);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName }) => {
      if (selected?.size && !selected.has(assetName)) return;
      if (entry.isDirectory() && section === 'skills' && inputs?.generated('skills/' + assetName)) return;
      if (entry.isFile() && section !== 'skills' && inputs?.generated(section + '/' + entry.name)) return;
      const directory = entry.isDirectory() ? path.join(dirPath, entry.name) : undefined;
      const file = directory ? findLocalizedFile(directory, preferredFiles, userLanguage) : path.join(dirPath, entry.name);
      if (!file) return;

      const [body, metadata, bundle] = await Promise.all([
        fs.promises.readFile(file, 'utf8'),
        directory && section === 'agents' ? readJsonIfExists(path.join(directory, 'index.json')) : {},
        directory && section === 'skills' ? loadAssetBundle(directory) : {},
      ]);
      if (entry.isFile() && entry.name === assetName + '.md')
        inputs?.authored(section, assetName, body);
      const { attributes, content } = parseMarkdownWithFrontmatter(body);
      (config[section] ??= {})[assetName] = {
        ...metadata,
        ...attributes,
        content,
        ...(section === 'commands' || section === 'agents' ? { prompt: content } : {}),
        ...bundle,
      };
    }),
  );
}

async function loadHooks(config: MergedConfig, dirPath: string, userLanguage?: string): Promise<void> {
  if (!assetStat(dirPath)) return;
  const hooks: NonNullable<MergedConfig['hooks']> = {};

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
  if (Object.keys(hooks).length) config.hooks = hooks;
}

async function loadToolConfigs(config: MergedConfig, toolsDir: string): Promise<void> {
  if (!assetStat(toolsDir)) return;
  const tools = (config.tools ??= {});

  const entries = await fs.promises.readdir(toolsDir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry) => {
        const toolName = entry.name;
        const toolDir = path.join(toolsDir, toolName);
        const configPath = path.join(toolDir, 'config.json');
        if (!assetStat(configPath)) return;
        tools[toolName] = await readJsonIfExists(configPath);
      }),
  );
}

async function loadMcpConfig(config: MergedConfig, dirPath: string): Promise<void> {
  const mcpPath = path.join(dirPath, 'mcp.json');
  if (!assetStat(mcpPath)) return;
  const mcp = await readJsonIfExists(mcpPath);
  const parsed = McpSourceSchema.safeParse(mcp);
  if (!parsed.success) {
    throw new ConfigError(`${path.basename(dirPath)}/mcp.json: ${t('common.invalid_mcp') || parsed.error.issues[0].message}`);
  }
  config.mcp = mcp;
}

export async function loadAssetsFromDir(dirPath: string, userLanguage?: string, selected?: ReadonlySet<string>, shared = false, inputs?: ProjectInputs): Promise<MergedConfig> {
  const config: MergedConfig = {};

  if (selected) {
    await loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], userLanguage, selected, inputs);
    return config;
  }
  if (!config.context) config.context = {};

  const topLevelAgentsFile = !shared && findLocalizedFile(dirPath, ['AGENTS.md'], userLanguage);
  if (topLevelAgentsFile) {
    config.context.global = await fs.promises.readFile(topLevelAgentsFile, 'utf8');
  }

  await Promise.all([
    loadNamedAssetDir(config, path.join(dirPath, 'rules'), 'rules', ['prompt.md', 'AGENTS.md'], userLanguage, undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], userLanguage, undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'agents'), 'agents', ['prompt.md', 'AGENTS.md'], userLanguage, undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'commands'), 'commands', ['prompt.md'], userLanguage),
    loadHooks(config, path.join(dirPath, 'hooks'), userLanguage),
    !shared && loadToolConfigs(config, path.join(dirPath, 'tools')),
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
  return (await resolvePreset(presetName, userLanguage, sourceOptions)).config;
}

export async function resolvePreset(
  presetName: string,
  userLanguage?: string,
  sourceOptions: CapabilitySourceOptions = {},
): Promise<LoadedCapabilities> {
  if (!presetName) {
    return { config: {} };
  }
  return loadPresetRecursive(presetName, userLanguage, [], sourceOptions);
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
  let archiveRoot: string | undefined;
  if (sourceOptions.frozen) {
    const root = sourceOptions.baseDir ?? process.cwd();
    archiveRoot = (sourceOptions.checkPackage ?? lockedPackages(root))(parentPresetPath ?? root, packageName, presetPath);
  }
  // Validate the complete list before resolving a child. Dropping an entry silently
  // would make an incomplete team preset look up to date on the next check.
  const metadata = PresetMetadataSchema.safeParse(packageJson.ai);
  if (!metadata.success) {
    const issue = metadata.error.issues[0];
    const field = issue.path.map(key => typeof key === 'number' ? `[${key}]` : `.${String(key)}`).join('');
    throw new ConfigError(`${packageName}/package.json#ai${field}: ${t('common.invalid_preset') || issue.message}`);
  }

  let mergedConfig: MergedConfig = {};
  let mergedExtensions: Record<string, Record<string, unknown>> | undefined;

  for (const nestedPresetName of metadata.data?.presets ?? []) {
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
  }

  const capabilityResult = await loadCapabilityRefs(
    metadata.data?.capabilities,
    presetPath,
    userLanguage,
    { ...sourceOptions, archiveRoot },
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

  const selfConfig = await loadAssetsFromDir(presetPath, userLanguage, sourceOptions.selectedSkills);
  return {
    config: mergeConfigWithLayeredContext(mergedConfig, selfConfig),
    ...(mergedExtensions ? { extensions: mergedExtensions } : {}),
  };
}
