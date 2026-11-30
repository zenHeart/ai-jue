import { ConfigSchema, MergedConfig } from './config';
import {
  loadPresetWithLock,
  loadAssetsFromDir,
  resolveContentLanguage,
} from './preset';
import path from 'path';
import fs from 'fs';
import { normalizeConfig } from './normalize';
import { mergeConfigWithLayeredContext } from './merge';
import { stripManagedBlock } from 'ai-jue-core';
import {
  loadCapabilityRefs,
  mergeCapabilityExtensions,
  mergeCapabilityLocks,
  readCapabilityLock,
  verifyCapabilityLock,
  CapabilitySourceOptions,
} from './capability-source';

/** Internal bridge carrying Extension-owned Canonical values to Adapters. */
export const RESOLVED_EXTENSION_CAPABILITIES = Symbol.for('ai-jue.resolved-extension-capabilities');

export interface ResolveFinalConfigOptions extends CapabilitySourceOptions {
  /** Persist the resolved Capability lock. Read-only apply modes set this to false. */
  persistLock?: boolean;
}

function assertFrozenExtensionLock(
  lockPath: string,
  lock: Awaited<ReturnType<typeof mergeCapabilityLocks>>,
): void {
  const extensionEntries = Object.entries(lock.capabilities).filter(
    ([, entry]) => entry.registration !== undefined,
  );
  if (extensionEntries.length === 0) return;
  if (!fs.existsSync(lockPath)) {
    throw new Error(
      'Frozen resolution requires ai-jue.lock entries for Extension-owned Capabilities',
    );
  }
  let previous: Awaited<ReturnType<typeof mergeCapabilityLocks>>;
  try {
    previous = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as Awaited<ReturnType<typeof mergeCapabilityLocks>>;
  } catch {
    throw new Error('Frozen resolution requires a readable ai-jue.lock');
  }
  for (const [name, entry] of extensionEntries) {
    const locked = previous?.capabilities?.[name];
    if (!locked || JSON.stringify(locked) !== JSON.stringify(entry)) {
      throw new Error(
        `Frozen Capability lock mismatch for "${name}". ` +
          'Refresh ai-jue.lock before rerunning with --frozen.',
      );
    }
  }
}

/**
 * Loads external asset files defined in the 'extends' property of ai.config.js.
 * 
 * @param extendsConfig - Map of categories to file paths
 * @param rootDir - Root directory for resolving relative paths
 * @returns A partial MergedConfig containing the loaded assets
 */
async function loadExtendedAssets(extendsConfig: { [key: string]: string | string[] }, rootDir: string): Promise<MergedConfig> {
    const config: MergedConfig = {};
    await Promise.all(Object.entries(extendsConfig).map(async ([key, value]) => {
      if (!config[key]) config[key] = {};
      
      const paths = Array.isArray(value) ? value : [value];
      await Promise.all(paths.map(async (p) => {
          const absPath = path.resolve(rootDir, p);
          if (fs.existsSync(absPath)) {
              const content = await fs.promises.readFile(absPath, 'utf8');
              const name = path.basename(absPath, path.extname(absPath));
              config[key][name] = { content };
          } else {
              console.warn(`Extended asset not found: ${absPath}`);
          }
      }));
    }));
    return config;
}

/**
 * Resolves the final configuration by aggregating all sources in the following priority:
 * 1. Base/Dependency Presets
 * 2. Current Preset
 * 3. Local .ai/ directory assets
 * 4. Project root AGENTS.md
 * 5. Extended assets (from 'extends' property)
 * 6. Explicit user configuration in ai.config.js
 * 
 * Finally, the configuration is normalized via normalizeConfig.
 * 
 * @param userConfig - The initial configuration loaded from ai.config.js
 * @returns The fully resolved and layered configuration
 */
export async function resolveFinalConfig(
  userConfig: MergedConfig,
  sourceOptions: ResolveFinalConfigOptions = {},
): Promise<MergedConfig> {
    const { persistLock = true, ...capabilitySourceOptions } = sourceOptions;
    const lockPath = path.join(process.cwd(), 'ai-jue.lock');
    // Read and validate any existing lock before resolving sources under
    // `--frozen`, so corrupted or missing locks fail fast and never mutate.
    const frozenLock = capabilitySourceOptions.frozen
      ? readCapabilityLock(lockPath)
      : null;
    if (
      capabilitySourceOptions.frozen &&
      !frozenLock &&
      userConfig.capabilities &&
      Object.keys(userConfig.capabilities).length > 0
    ) {
      throw new Error(
        'Frozen resolution requires an existing ai-jue.lock; run jue apply without --frozen first',
      );
    }
    let finalConfig: MergedConfig = { };
    let extensionValues: Record<string, Record<string, unknown>> | undefined;
    const locks = [];
    const contentLanguage = resolveContentLanguage(userConfig.language);

    let presets: string[] = [];
    if (userConfig.presets && Array.isArray(userConfig.presets)) {
      presets = userConfig.presets;
    } else if (userConfig.preset) {
      presets = [userConfig.preset];
    } else {
      try {
        require.resolve('jue-preset-base/package.json');
        presets = ['base'];
      } catch {
        // jue-preset-base not installed, proceed without preset
      }
    }

    if (presets.length > 0) {
      for (const presetName of presets) {
         const preset = await loadPresetWithLock(
           presetName,
           contentLanguage,
           capabilitySourceOptions,
         );
         finalConfig = mergeConfigWithLayeredContext(finalConfig, preset.config);
         extensionValues = mergeCapabilityExtensions(
           extensionValues,
           preset.extensions,
           capabilitySourceOptions.registry,
         );
         locks.push(preset.lock);
      }
    }

    const localAiDir = path.join(process.cwd(), '.ai');
    const localJueDir = path.join(process.cwd(), '.jue');

    if (fs.existsSync(localAiDir)) {
      const localAssets = await loadAssetsFromDir(localAiDir, contentLanguage);
      finalConfig = mergeConfigWithLayeredContext(finalConfig, localAssets);
    } else if (fs.existsSync(localJueDir)) {
      const localAssets = await loadAssetsFromDir(localJueDir, contentLanguage);
      finalConfig = mergeConfigWithLayeredContext(finalConfig, localAssets);
    }
    
    const rootAgentsFile = path.join(process.cwd(), 'AGENTS.md');
    if (fs.existsSync(rootAgentsFile)) {
        const rawContent = await fs.promises.readFile(rootAgentsFile, 'utf8');
        const userContent = stripManagedBlock(rawContent);
        if (userContent) {
            const rootConfig: MergedConfig = {
                context: {
                    global: userContent
                }
            };
            finalConfig = mergeConfigWithLayeredContext(finalConfig, rootConfig);
        }
    }

    if (userConfig.extends) {
      const extendedAssets = await loadExtendedAssets(userConfig.extends, process.cwd());
      finalConfig = mergeConfigWithLayeredContext(finalConfig, extendedAssets);
    }

    const rootCapabilities = await loadCapabilityRefs(
      userConfig.capabilities,
      process.cwd(),
      contentLanguage,
      capabilitySourceOptions,
    );
    finalConfig = mergeConfigWithLayeredContext(
      finalConfig,
      rootCapabilities.config,
    );
    extensionValues = mergeCapabilityExtensions(
      extensionValues,
      rootCapabilities.extensions,
      capabilitySourceOptions.registry,
    );
    locks.push(rootCapabilities.lock);

    const { capabilities: _capabilities, ...canonicalUserConfig } = userConfig;
    finalConfig = mergeConfigWithLayeredContext(
      finalConfig,
      canonicalUserConfig as MergedConfig,
    );
    const normalized = normalizeConfig(finalConfig);
    const parsed = ConfigSchema.parse(normalized);
    if (extensionValues) {
      Object.defineProperty(parsed, RESOLVED_EXTENSION_CAPABILITIES, {
        value: extensionValues,
        enumerable: false,
        configurable: false,
        writable: false,
      });
    }
    const lock = mergeCapabilityLocks(...locks);
<<<<<<< HEAD
    if (capabilitySourceOptions.frozen) {
      // Frozen mode verifies against the pre-read lock and never rewrites it.
      verifyCapabilityLock(lock, frozenLock);
    } else if (persistLock) {
=======
    if (sourceOptions.frozen) {
      assertFrozenExtensionLock(path.join(process.cwd(), 'ai-jue.lock'), lock);
    }
    if (persistLock) {
      const lockPath = path.join(process.cwd(), 'ai-jue.lock');
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
      if (Object.keys(lock.capabilities).length > 0) {
        await fs.promises.writeFile(
          lockPath,
          `${JSON.stringify(lock, null, 2)}\n`,
          'utf8',
        );
      } else if (fs.existsSync(lockPath)) {
        // No ai.capabilities were resolved this run. Leaving a previous run's
        // lock in place would let readers (e.g. `jue capability update`)
        // mistake it for evidence that something was just resolved.
        await fs.promises.unlink(lockPath);
      }
    }
    return parsed;
}
