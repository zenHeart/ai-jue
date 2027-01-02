import { isDeepStrictEqual } from 'node:util';
import { ownership } from './ownership';
import type { BuiltinAdapterBootstrap } from './builtin-adapter-bootstrap';
import { ConfigSchema, MergedConfig } from './config';
import {
  resolvePreset,
  loadAssetsFromDir,
} from './preset';
import path from 'path';
import fs from 'fs';
import { normalizeConfig } from './normalize';
import { layeredInstructions, mergeConfigWithLayeredContext, mergeOrderedSkillLayer } from './merge';
import { normalizePresetPackageName } from './preset-name';
import { assertNoLiteralCredentials, CanonicalDocumentSchema, hashArtifactContent, resolvePathWithinRoot, stripManagedBlock, stripManagedBlocksPreservingText, toCanonicalDocument } from 'ai-jue-core';
import { assertProjectInputs } from './frozen';
import { isProjectMarkdown, ASSET_DIR, CONFIG_FILE, EXTENSION_ASSET_FILE, userHome } from './paths';
import {
  loadCapabilityRefs,
  mergeCapabilityExtensions,
  CapabilitySourceOptions,
} from './capability-source';

/** Internal bridge carrying Extension-owned Canonical values to Adapters. */
export const RESOLVED_EXTENSION_CAPABILITIES = Symbol.for('ai-jue.resolved-extension-capabilities');

/** Keep canonical values separate from the trusted package names in config.extensions. */
export function attachExtensionValues(config: MergedConfig, values?: Record<string, Record<string, unknown>>): void {
  if (values) Object.defineProperty(config, RESOLVED_EXTENSION_CAPABILITIES, { value: values });
}

/** Root user text is already visible to native AGENTS.md consumers. */
export const PROJECT_INSTRUCTIONS = Symbol('project-instructions');

export interface ResolveFinalConfigOptions extends CapabilitySourceOptions {
  /** Directory that owns jue.config.js and .agents/. Defaults to cwd. */
  configRoot?: string;
  home?: string;
  authored?: Map<string, string>;
  composition?: readonly BuiltinAdapterBootstrap[];
}

/**
 * Resolve declared dependencies first, then explicit references, local assets,
 * project instructions and inline fields. Installed packages never opt in a project.
 */
export async function resolveFinalConfig(
  userConfig: MergedConfig,
  sourceOptions: ResolveFinalConfigOptions = {},
): Promise<MergedConfig> {
  const { configRoot = process.cwd(), authored, composition, ...options } = sourceOptions;
  const capabilitySourceOptions = { baseDir: configRoot, ...options };
  const home = userHome(options.home);
  const store = ownership(configRoot, path.relative(configRoot, home) ? 'project' : 'user', {
    home, runtimeDir: userConfig.runtimeDir, source: configRoot, composition,
  });
  if (options.frozen && [CONFIG_FILE, ASSET_DIR, 'AGENTS.md', '.git'].some(file => fs.existsSync(path.join(configRoot, file)))) {
    assertProjectInputs(configRoot, dir => store.generated(dir, true));
  }
  let finalConfig: MergedConfig = {};
  let extensionValues: Record<string, Record<string, unknown>> | undefined;

  const skillOwners = new Map<string, string>();
  for (const presetName of userConfig.presets ?? []) {
    const preset = await resolvePreset(
      presetName,
      capabilitySourceOptions,
    );
    finalConfig = mergeOrderedSkillLayer(finalConfig, preset.config, normalizePresetPackageName(presetName), skillOwners, preset.skillOrigins);
    extensionValues = mergeCapabilityExtensions(
      extensionValues,
      preset.extensions,
      capabilitySourceOptions.registry,
    );
  }

  const rootCapabilities = await loadCapabilityRefs(
    userConfig.capabilities,
    configRoot,
    capabilitySourceOptions,
  );
  finalConfig = mergeOrderedSkillLayer(
    finalConfig, rootCapabilities.config, 'project (capability references)', skillOwners,
  );
  extensionValues = mergeCapabilityExtensions(
    extensionValues,
    rootCapabilities.extensions,
    capabilitySourceOptions.registry,
  );

  const local = resolvePathWithinRoot(configRoot, ASSET_DIR, { rejectSymlinks: true });
  if (fs.existsSync(local)) {
    const assets = await loadAssetsFromDir(local, sourceOptions.selectedSkills, true, {
      generated(file) {
        const relative = ASSET_DIR + '/' + file;
        return store.generated(relative, isProjectMarkdown(relative));
      },
      authored(section, name, body) {
        if ((section === 'rules' || section === 'agents') && !userConfig[section]?.[name])
          authored?.set(ASSET_DIR + '/' + section + '/' + name + '.md', hashArtifactContent(body));
      },
    });
    // A missing receipt can mean either an original or a stale projection.
    // Never let the latter silently shadow a new upstream version.
    for (const [name, localSkill] of Object.entries(assets.skills ?? {})) {
      const upstream = finalConfig.skills?.[name];
      if (!upstream) continue;
      const canonical = (skill: typeof upstream) =>
        toCanonicalDocument(normalizeConfig({ skills: { [name]: { ...skill } } })).skills?.[name];
      if (!isDeepStrictEqual(canonical(localSkill), canonical(upstream)))
        throw new Error("Ambiguous skill " + name + ". Compare both sources and select one or rename it.");
    }
    finalConfig = mergeConfigWithLayeredContext(finalConfig, assets);
  }
  if (!sourceOptions.selectedSkills) {
    const captured = resolvePathWithinRoot(configRoot, ASSET_DIR + '/' + EXTENSION_ASSET_FILE, { rejectSymlinks: true });
    if (fs.existsSync(captured)) {
      if (!options.registry) throw new Error('Captured Extension values require a trusted registry');
      const extensions = CanonicalDocumentSchema.shape.extensions.unwrap().parse(
        JSON.parse(await fs.promises.readFile(captured, 'utf8')),
      );
      assertNoLiteralCredentials(extensions, 'Captured Extension values');
      const validated = options.registry.validateDocument({ extensions }).extensions;
      assertNoLiteralCredentials(validated, 'Captured Extension values');
      extensionValues = mergeCapabilityExtensions(extensionValues, validated, options.registry);
    }
  }
  let projectInstructions: { root: string; managed: string } | undefined;
  if (!sourceOptions.selectedSkills) {
    const instructions = resolvePathWithinRoot(configRoot, 'AGENTS.md', { rejectSymlinks: true });
    if (fs.existsSync(instructions)) {
      const text = await fs.promises.readFile(instructions, 'utf8');
      const global = stripManagedBlock(text);
      // Even a block-only file needs reconciliation when its last source disappears.
      if (global || stripManagedBlocksPreservingText(text) !== text) {
        projectInstructions = { root: configRoot, managed: layeredInstructions(finalConfig, userConfig) };
      }
      if (global) {
        finalConfig = mergeConfigWithLayeredContext(finalConfig, { context: { global } });
      }
    }
  }

  const { capabilities: _capabilities, ...canonicalUserConfig } = userConfig;
  finalConfig = mergeConfigWithLayeredContext(
    finalConfig,
    canonicalUserConfig as MergedConfig,
  );
  const normalized = normalizeConfig(finalConfig);
  const parsed = ConfigSchema.parse(normalized);
  if (projectInstructions) Object.defineProperty(parsed, PROJECT_INSTRUCTIONS, { value: projectInstructions });
  attachExtensionValues(parsed, extensionValues);
  return parsed;
}
