import { lockedPackages } from './frozen';
import path from 'path';
import fs from 'fs';
import { ConfigError, McpSourceSchema, type MergedConfig, PresetMetadataSchema } from './config';
import { t } from './i18n';
import { mergeConfigWithLayeredContext, mergeOrderedSkillLayer } from './merge';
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
  findAssetFile,
  loadAgentFromDir,
  loadAssetBundle,
  loadCommandFromDir,
  loadHookFromDir,
  loadRuleFromDir,
  loadSkillFromDir,
  parseMarkdownWithFrontmatter,
  readJsonIfExists,
} from './capability-source/builtin-loaders';

export {
  loadAgentFromDir,
  loadCommandFromDir,
  loadHookFromDir,
  loadRuleFromDir,
  loadSkillFromDir,
};

type AssetEntry = Pick<fs.Dirent, 'name' | 'isFile' | 'isDirectory'>;

/** A single-skill receive must not enumerate an entire shared source directory. */
function selectedEntries(root: string, names: ReadonlySet<string>): AssetEntry[] {
  const candidates = new Set<string>();
  for (const name of names) {
    if (!name || name === '.' || name === '..' || /[\\/\0:]/.test(name))
      throw new Error('Invalid selected skill name');
    candidates.add(name);
    candidates.add(name + '.md');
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
): FlatMarkdownEntry[] {
  const flatEntries = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => ({ entry, assetName: entry.name.slice(0, -3) }));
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
  selected?: ReadonlySet<string>,
  inputs?: ProjectInputs,
): Promise<void> {
  if (!assetStat(dirPath)) return;

  const entries = selected?.size
    ? selectedEntries(dirPath, selected)
    : await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries(section, entries);
  await Promise.all(
    assetEntries.map(async ({ entry, assetName }) => {
      if (selected?.size && !selected.has(assetName)) return;
      if (entry.isDirectory() && section === 'skills' && inputs?.generated('skills/' + assetName)) return;
      if (entry.isFile() && section !== 'skills' && inputs?.generated(section + '/' + entry.name)) return;
      const directory = entry.isDirectory() ? path.join(dirPath, entry.name) : undefined;
      const file = directory ? findAssetFile(directory, preferredFiles) : path.join(dirPath, entry.name);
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

async function loadHooks(config: MergedConfig, dirPath: string): Promise<void> {
  if (!assetStat(dirPath)) return;
  const hooks: NonNullable<MergedConfig['hooks']> = {};

  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const assetEntries = selectDualModeEntries('hooks', entries);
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
        const promptPath = findAssetFile(hookDir, ['prompt.md']);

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

export async function loadAssetsFromDir(dirPath: string, selected?: ReadonlySet<string>, shared = false, inputs?: ProjectInputs): Promise<MergedConfig> {
  const config: MergedConfig = {};

  if (selected) {
    await loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], selected, inputs);
    return config;
  }
  if (!config.context) config.context = {};

  const topLevelAgentsFile = !shared && findAssetFile(dirPath, ['AGENTS.md']);
  if (topLevelAgentsFile) {
    config.context.global = await fs.promises.readFile(topLevelAgentsFile, 'utf8');
  }

  await Promise.all([
    loadNamedAssetDir(config, path.join(dirPath, 'rules'), 'rules', ['prompt.md', 'AGENTS.md'], undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'skills'), 'skills', ['SKILL.md'], undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'agents'), 'agents', ['prompt.md', 'AGENTS.md'], undefined, inputs),
    loadNamedAssetDir(config, path.join(dirPath, 'commands'), 'commands', ['prompt.md']),
    loadHooks(config, path.join(dirPath, 'hooks')),
    !shared && loadToolConfigs(config, path.join(dirPath, 'tools')),
    loadMcpConfig(config, dirPath),
  ]);

  return config;
}

export async function loadPreset(
  presetName: string,
  sourceOptions: CapabilitySourceOptions = {},
): Promise<MergedConfig> {
  if (!presetName) return {};
  return (await resolvePreset(presetName, sourceOptions)).config;
}

/** Internal diagnostic metadata; never serialized or used for ownership. */
interface ResolvedPreset extends LoadedCapabilities {
  skillOrigins: ReadonlyMap<string, string>;
}

export async function resolvePreset(
  presetName: string,
  sourceOptions: CapabilitySourceOptions = {},
): Promise<ResolvedPreset> {
  if (!presetName) {
    return { config: {}, skillOrigins: new Map() };
  }
  return loadPresetRecursive(presetName, [], sourceOptions);
}

async function loadPresetRecursive(
  presetName: string,
  resolvingStack: string[],
  sourceOptions: CapabilitySourceOptions,
  parentPresetPath?: string,
): Promise<ResolvedPreset> {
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

  const skillOwners = new Map<string, string>();
  for (const nestedPresetName of metadata.data?.presets ?? []) {
    const nestedPreset = await loadPresetRecursive(
      nestedPresetName,
      nextStack,
      sourceOptions,
      presetPath,
    );
    mergedConfig = mergeOrderedSkillLayer(mergedConfig, nestedPreset.config, normalizePresetPackageName(nestedPresetName), skillOwners, nestedPreset.skillOrigins);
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
    { ...sourceOptions, archiveRoot },
  );
  const referenceOrigin = packageName + ' (capability references)';
  mergedConfig = mergeOrderedSkillLayer(
    mergedConfig, capabilityResult.config, referenceOrigin, skillOwners,
  );
  mergedExtensions = mergeCapabilityExtensions(
    mergedExtensions,
    capabilityResult.extensions,
    sourceOptions.registry,
  );

  const selfConfig = await loadAssetsFromDir(presetPath, sourceOptions.selectedSkills);
  // Propagate winning declaration chains, marking layers that can retain
  // inherited fields instead of claiming a single leaf owns the whole bundle.
  const skillOrigins = new Map(
    Array.from(skillOwners, ([name, origin]) => [
      name, origin === referenceOrigin ? origin : packageName + ' -> ' + origin,
    ]),
  );
  for (const name of Object.keys(selfConfig.skills ?? {})) {
    const inherited = skillOrigins.get(name);
    if (inherited) skillOrigins.set(name, inherited + ' + self assets');
  }
  return {
    skillOrigins,
    config: mergeConfigWithLayeredContext(mergedConfig, selfConfig),
    ...(mergedExtensions ? { extensions: mergedExtensions } : {}),
  };
}
