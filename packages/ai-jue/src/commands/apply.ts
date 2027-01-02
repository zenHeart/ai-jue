import { parseMove } from "../skill-move";
import { executePrepared } from "../core-apply";
import { assertCommitted, lockedPackages } from "../frozen";
import { buildDevDependencyInstallArgs, detectPackageManager, packageManagerExecutable, packageManagerSpawnOptions } from "../package-manager";
import { Arguments, CommandBuilder } from "yargs";
import path from "path";
import fs from "fs";
import chokidar from "chokidar";
import { spawnSync } from "child_process";
import { loadConfig, MergedConfig } from "../config";
import { attachExtensionValues, PROJECT_INSTRUCTIONS, resolveFinalConfig } from "../resolver";
import pc from "picocolors";
import ora from "ora";
import { createInterface } from "readline/promises";
import { logger } from "../logger";
import { t } from "../i18n";
import { CONFIG_FILE, ASSET_DIR, sourceRoot, userHome, workspaceRoot } from "../paths";
import {
  hashArtifactContent,
  toCanonicalDocument,
  type ApplyScope,
  type CapabilityRegistry,
  type ExecutionResult,
} from "ai-jue-core";
import {
  isTargetEnabled,
  resolveTargetSelection,
} from "../artifact-kind";
import {
  hasSourceAssets,
  prepareCoreAdapter,
  runCoreAdapter,
  runPreparedCoreAdapter,
  RunCoreAdapterOptions,
  type PreparedCoreAdapter,
} from "../core-apply";
import {
  bindSelectedAdapterConversions,
  loadAdapterSelection,
  resolveAdapterProvider,
  loadCapabilityRegistry,
  resolveExtensionPackage,
} from "../extension-loader";
import {
  adapterPackageName,
  AdapterCatalog,
  BUILTIN_AUTO_INSTALL_ADAPTERS,
  findAdapterPackageNames,
  loadAdapterCatalog,
  resolveAdapterAlias,
} from "../adapter-discovery";
import { activeAgent, hasNativeMarker } from "../discovery";
import { BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap } from "../builtin-adapter-bootstrap";

export { BUILTIN_AUTO_INSTALL_ADAPTERS, resolveAdapterAlias } from "../adapter-discovery";

export const command = "apply";
export const describe = ""; // Managed in cli.ts for dynamic translation

export const builder: CommandBuilder = (yargs) => {
  return yargs
    .option("retire-skill", { type: "string", requiresArg: true, description: "Move one verified old skill to a local backup" })
    .option("restore-skill", { type: "string", requiresArg: true, description: "Restore one retired skill to its original directory" })
    .option("retire-output", { type: "string", requiresArg: true, description: "Back up and remove one retained mapped output by ID" })
    .option("restore-output", { type: "string", requiresArg: true, description: "Restore one retired mapped output by ID" })
    .option("detach-consumer", { type: "string", requiresArg: true, description: "Unregister one departing consumer, keeping the shared copy" })
    .option("shared-asset", { type: "string", requiresArg: true, description: "Select the shared asset ID from the remaining Adapter's preview" })
    .option("confirm-plan", { type: "string", requiresArg: true, description: "Confirm the exact move shown by --dry-run" })
    .option("base-skills", { type: "boolean", description: "Install just the starter skills from jue-preset-base", conflicts: ["skill", "config", "sync"] })
    .option("skill", { type: "string", array: true, requiresArg: true, description: "Apply only named skill bundles, preserving all other files", conflicts: "sync" })
    .option("sync", { type: "boolean", description: "Receive personal skills from the bound repository" })
    .option("trust-revision", { description: "Allow this exact reviewed commit for the current operation", type: "string", requiresArg: true })
    .option("accept-remote", { type: "string", requiresArg: true, description: "Replace the selected TARGET/NAME with the reviewed remote skill" })
    .option("compare", { type: "string", requiresArg: true, implies: "sync", description: "List local and incoming file pairs for TARGET/NAME" })
    .option("undo", { type: "boolean", implies: "sync", description: "Undo the last receive on this device" })
    .option("publish", { description: "Publish one local TARGET/NAME to the bound repository", type: "string", requiresArg: true, conflicts: "restore" })
    .option("restore", { description: "Publish a historical TARGET/NAME with --revision", type: "string", requiresArg: true, implies: "revision" })
    .option("revision", { description: "Full commit ID to restore from", type: "string", requiresArg: true, implies: "restore" })
    .option("disconnect", { description: "Stop automatic receive and unbind this device, keeping installed skills", type: "boolean", conflicts: ["automatic", "publish", "restore"] })
    .option("automatic", { description: "Turn scheduled receive on or off for this device", type: "string", choices: ["on", "off"], conflicts: ["publish", "restore"] })
    .implies("trust-revision", "sync")
    .implies("accept-remote", "sync")
    .implies("publish", "sync")
    .implies("restore", "sync")
    .implies("disconnect", "sync")
    .implies("automatic", "sync")
    .option("watch", {
      alias: "w",
      type: "boolean",
      description: t("commands.apply.watch_describe"),
      default: false,
    })
    .option("adapter", {
      type: "string",
      array: true,
      requiresArg: true,
      description: t("commands.apply.adapter_describe"),
    })
    .option("all", {
      alias: "a",
      type: "boolean",
      description: t("commands.apply.all_describe"),
      default: false,
    })
    .option("from", {
      type: "string",
      description: t("commands.apply.from_describe", {
        defaultValue: "Read Canonical assets directly from this source Adapter",
      }),
    })
    .option("config", {
      type: "string",
      description: t("commands.apply.config_describe", {
        defaultValue: "Path to jue.config.js or an asset repository directory",
      }),
    })
    .option("skip-unsupported", {
      type: "boolean",
      default: false,
      description: t("commands.apply.skip_unsupported_describe", {
        defaultValue: "Skip Capability subsets that a target declares unsupported",
      }),
    })
    .option("frozen", {
      type: "boolean",
      description: "Require immutable Capability Source references",
      default: false,
    })
    .option("dry-run", {
      type: "boolean",
      description: t("commands.apply.dry_run_describe"),
      default: false,
    })
    .option("check", {
      type: "boolean",
      description: t("commands.apply.check_describe"),
      default: false,
    })
    .option("artifact", {
      type: "string",
      description: t("commands.apply.artifact_describe"),
    })
    .option("scope", {
      type: "string",
      choices: ["project", "user"] as const,
      description: t("commands.apply.scope_describe"),
    });
};

export function parseRequestedAdapters(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  // Let the project catalog resolve IDs before expanding conventional package names.
  const expanded = list
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(expanded)];
}

/** `targets.<adapter>.enabled=false` excludes discovery and `--all`. */
export function filterEnabledAdapters(
  adapterNames: string[],
  config: MergedConfig,
  catalog?: AdapterCatalog,
): string[] {
  return adapterNames.filter((adapterName) => {
    if (config.targets?.[adapterName]?.enabled === false) return false;
    const packageName = adapterPackageName(adapterName);
    if (config.targets?.[packageName]?.enabled === false) return false;
    const canonicalSelection = catalog?.canonicalSelection(adapterName);
    if (canonicalSelection && config.targets?.[canonicalSelection]?.enabled === false) return false;
    const adapter = catalog?.resolveAdapter(adapterName);
    return isTargetEnabled(config, adapter?.id ?? packageName, adapter?.metadata);
  });
}

function declaredExtensionsOf(config: MergedConfig): string[] | null {
  return Array.isArray(config.extensions)
    ? config.extensions.map(entry => entry.trim()).filter(Boolean)
    : null;
}

/** Match the source against the same project allowlist as the targets before reading files. */
function sourceAdapterFor(
  from: string,
  config: MergedConfig,
  baseDir: string,
  composition: readonly BuiltinAdapterBootstrap[],
  onConflict: (message: string) => void,
) {
  const declared = declaredExtensionsOf(config);
  if (!declared) {
    const selection = resolveAdapterAlias(from, baseDir, composition);
    return { selection, ...resolveAdapterProvider(selection, baseDir) };
  }
  const catalog = loadAdapterCatalog(declared.map(adapterPackageName), baseDir, { onConflict });
  const selection = catalog.resolve(from);
  const adapter = selection && catalog.resolveAdapter(selection);
  if (!selection || !adapter) throw new Error(t("commands.apply.source_not_declared", { source: from }));
  const { packageName, packageDir } = catalog.resolveEntry(selection)!;
  return { selection, adapter, packageName, packageDir };
}

function resolveDeclaredPackageName(selection: string, baseDir: string = process.cwd()): string {
  const packageName = adapterPackageName(selection);
  try {
    return resolveExtensionPackage(packageName, baseDir).name;
  } catch {
    return adapterPackageName(resolveAdapterAlias(selection, baseDir));
  }
}

/**
 * Returns the normalized Extension allowlist when `config.extensions` is
 * declared, or `null` for automatic discovery when omitted.
 */
export function getTrustedExtensions(
  config: MergedConfig,
  baseDir: string = process.cwd(),
): Set<string> | null {
  if (!Array.isArray(config.extensions)) {
    return null;
  }
  const trusted = new Set<string>();
  for (const entry of config.extensions) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    trusted.add(trimmed);
    trusted.add(resolveDeclaredPackageName(trimmed, baseDir));
  }
  return trusted;
}

export function isExtensionTrusted(
  adapterName: string,
  config: MergedConfig,
  baseDir: string = process.cwd(),
): boolean {
  const trusted = getTrustedExtensions(config, baseDir);
  if (trusted === null) return true;
  const packageName = adapterPackageName(adapterName);
  return trusted.has(packageName) || trusted.has(adapterPackageName(resolveAdapterAlias(packageName, baseDir)));
}

/**
 * Gates discovered or requested Adapters against `config.extensions` when
 * declared, emitting a visible warning once for each unlisted package.
 */
export function filterTrustedAdapters(
  adapterNames: string[],
  config: MergedConfig,
  warned: Set<string> = new Set(),
  baseDir: string = process.cwd(),
): { allowed: string[]; blocked: string[] } {
  const trusted = getTrustedExtensions(config, baseDir);
  if (trusted === null) {
    return { allowed: adapterNames, blocked: [] };
  }
  const allowed: string[] = [];
  const blocked: string[] = [];
  for (const adapterName of adapterNames) {
    const packageName = adapterPackageName(adapterName);
    if (trusted.has(packageName) || trusted.has(adapterPackageName(resolveAdapterAlias(packageName, baseDir)))) {
      allowed.push(adapterName);
    } else {
      blocked.push(adapterName);
      if (!warned.has(adapterName)) {
        warned.add(adapterName);
        logger.warn(
          pc.yellow(
            t("commands.apply.untrusted_extension", {
              packageName: adapterName,
            }),
          ),
        );
      }
    }
  }
  return { allowed, blocked };
}

function selectionFailure(allowed: string[]): string {
  return t(allowed.length ? "commands.apply.batch_rolled_back" : "commands.apply.no_adapter_selected");
}

function toAdapterShortName(adapterName: string): string {
  const packageName = adapterPackageName(adapterName);
  const prefix = "ai-jue-adapter-";
  return packageName.startsWith(prefix)
    ? packageName.slice(prefix.length)
    : packageName;
}

function parseManualSelection(
  raw: string,
  discoveredAdapters: string[],
  catalog?: AdapterCatalog,
): string[] {
  const input = raw.trim();
  if (!input) return [];
  if (input.toLowerCase() === "all") return discoveredAdapters;

  const picked = input
    .split(/[,\s，]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const resolved = picked
    .map((token) => {
      if (/^\d+$/.test(token)) {
        const idx = Number(token) - 1;
        return discoveredAdapters[idx];
      }
      return catalog?.resolve(token) ??
        discoveredAdapters.find(
          (name) =>
            name === token || toAdapterShortName(name) === token.toLowerCase(),
        ) ??
        resolveAdapterAlias(token);
    })
    .filter((item): item is string => Boolean(item));

  return [...new Set(resolved)];
}

async function promptManualAdapterSelection(
  discoveredAdapters: string[],
  catalog?: AdapterCatalog,
): Promise<string[]> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    logger.warn(pc.yellow(t("commands.apply.manual_selection_unavailable")));
    return [];
  }

  try {
    const Enquirer: any = require("enquirer");
    const MultiSelect = Enquirer.MultiSelect as any;
    const prompt = new MultiSelect({
      name: "adapters",
      message: t("commands.apply.manual_selection_intro"),
      hint: t("commands.apply.manual_selection_hint_inquirer"),
      choices: discoveredAdapters.map((adapter) => ({
        name: adapter,
        message: `${toAdapterShortName(adapter)} (${adapter})`,
      })),
      result(names: string[]) {
        return names;
      },
    });
    const selected = await prompt.run();
    if (!Array.isArray(selected)) return [];
    return selected.filter((item) => discoveredAdapters.includes(item));
  } catch (_error) {
    // Fallback for terminals that don't support interactive multiselect.
    logger.info(pc.cyan(t("commands.apply.manual_selection_intro")));
    discoveredAdapters.forEach((adapter, index) => {
      logger.log(
        `  ${index + 1}. ${toAdapterShortName(adapter)} (${adapter})`,
      );
    });
    logger.log(pc.dim(t("commands.apply.manual_selection_hint")));

    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      const answer = await rl.question(
        `${t("commands.apply.manual_selection_prompt")} `,
      );
      return parseManualSelection(answer, discoveredAdapters, catalog);
    } finally {
      rl.close();
    }
  }
}

export interface AdapterInstallRuntime {
  /** Host discovery defaults; an empty composition intentionally has no fallback candidates. */
  composition?: readonly BuiltinAdapterBootstrap[];
  /** Host-approved distribution policy; never derived from discovered project metadata. */
  autoInstallPackages?: ReadonlySet<string>;
  /** Injectable spawnSync hook for tests verifying auto-install guards. */
  spawnSync?: typeof spawnSync;
  /** Injectable resolution check for tests simulating missing packages. */
  canResolve?: (adapterName: string) => boolean;
}

function installAdapterPackage(
  adapterName: string,
  runtime: AdapterInstallRuntime = {},
): boolean {
  const packageName = adapterPackageName(adapterName);
  if (!(runtime.autoInstallPackages ?? BUILTIN_AUTO_INSTALL_ADAPTERS).has(packageName)) {
    return false;
  }
  // Test and hardened CI environments can forbid real package installation.
  // Injected installers remain allowed so auto-install behavior stays testable.
  if (process.env.AI_JUE_DISABLE_AUTO_INSTALL === "1" && runtime.spawnSync === undefined) {
    return false;
  }
  const pm = detectPackageManager();
  const args = buildDevDependencyInstallArgs(pm, packageName, { ignoreScripts: true });
  const runSpawn = runtime.spawnSync ?? spawnSync;
  logger.info(
    t("commands.apply.installing_adapter", {
      packageName,
      command: `${pm} ${args.join(" ")}`,
    }),
  );
  const result = runSpawn(packageManagerExecutable(pm), args, packageManagerSpawnOptions());
  return result.status === 0;
}

export async function ensureAdaptersInstalled(
  adapterNames: string[],
  allowInstall: boolean,
  runtime: AdapterInstallRuntime = {},
): Promise<string[]> {
  const resolveCheck = runtime.canResolve ?? canResolveAdapter;
  const ready: string[] = [];
  for (const adapterName of adapterNames) {
    const packageName = adapterPackageName(adapterName);
    if (resolveCheck(packageName)) {
      ready.push(adapterName);
      continue;
    }
    if (!allowInstall) {
      logger.warn(
        pc.yellow(t("commands.apply.read_only_missing_adapter", { packageName })),
      );
      continue;
    }
    if (!(runtime.autoInstallPackages ?? BUILTIN_AUTO_INSTALL_ADAPTERS).has(packageName)) {
      const pm = detectPackageManager();
      const args = buildDevDependencyInstallArgs(pm, packageName, { ignoreScripts: true });
      logger.warn(
        pc.yellow(
          t("commands.apply.auto_install_blocked", {
            packageName,
            command: `${pm} ${args.join(" ")}`,
          }),
        ),
      );
      continue;
    }
    const installed = installAdapterPackage(adapterName, runtime);
    if (installed && resolveCheck(packageName)) {
      logger.success(
        t("commands.apply.installed_adapter", { packageName }),
      );
      ready.push(adapterName);
    } else {
      logger.warn(
        t("commands.apply.install_adapter_failed", { packageName }),
      );
    }
  }
  return ready;
}

function canResolveAdapter(adapterName: string, baseDir = process.cwd()): boolean {
  const packageName = adapterPackageName(adapterName);
  const localPackageJson = path.join(
    path.resolve(baseDir, packageName),
    "package.json",
  );
  if (fs.existsSync(localPackageJson)) {
    return true;
  }
  try {
    require.resolve(packageName, {
      paths: [baseDir, __dirname],
    });
    return true;
  } catch {
    return false;
  }
}

function parseCliArtifact(argv: Arguments): string | undefined {
  const raw = argv.artifact;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function configuredAdapters(
  config: MergedConfig,
  catalog: AdapterCatalog | undefined,
  baseDir: string,
  composition: readonly BuiltinAdapterBootstrap[],
): string[] {
  return Object.entries(config.targets ?? {})
    .filter(([, selection]) => selection?.enabled !== false)
    .map(([name]) => catalog?.resolve(name) ?? resolveAdapterAlias(name, baseDir, composition));
}

async function runReadyAdapters(
  adapters: string[],
  config: MergedConfig,
  outputDir: string,
  coreOptions: RunCoreAdapterOptions = {},
): Promise<number> {
  if (adapters.length > 1) return runTransactionalAdapterList(adapters, config, outputDir, coreOptions);
  const [adapterName] = adapters;
  if (!isExtensionTrusted(adapterName, config, coreOptions.baseDir)) {
    logger.warn(
      pc.yellow(
        t("commands.apply.untrusted_extension", {
          packageName: adapterName,
        }),
      ),
    );
    process.exitCode = 1;
    return 1;
  }
  const adapterSpinner = ora(
    t("commands.apply.running_adapter", { name: adapterName }),
  ).start();
  try {
    const adapter = loadAdapterSelection(adapterName, coreOptions.baseDir ?? process.cwd());
    adapterSpinner.stop();
    return await runCoreAdapter(adapter, config, outputDir, { ...coreOptions, adapterSelection: adapterName });
  } catch (error: any) {
    adapterSpinner.fail(
      pc.red(
        t("commands.apply.adapter_failed", {
          name: adapterName,
          message: error.message,
        }),
      ),
    );
    const exitCode = typeof error?.exitCode === "number" ? error.exitCode : 1;
    process.exitCode = exitCode;
    return exitCode;
  }
}

async function runTransactionalAdapterList(
  adapterNames: string[],
  config: MergedConfig,
  outputDir: string,
  coreOptions: RunCoreAdapterOptions,
): Promise<number> {
  const prepared: PreparedCoreAdapter[] = [];
  let preparationExitCode = 0;

  for (const adapterName of adapterNames) {
    const spinner = ora(t("commands.apply.running_adapter", { name: adapterName })).start();
    try {
      if (!isExtensionTrusted(adapterName, config, coreOptions.baseDir)) {
        throw new Error(`Adapter "${adapterName}" is not trusted by this project.`);
      }
      const adapter = loadAdapterSelection(adapterName, coreOptions.baseDir ?? process.cwd());
      prepared.push(await prepareCoreAdapter(adapter, config, outputDir, { ...coreOptions, adapterSelection: adapterName }));
      spinner.stop();
    } catch (error: any) {
      spinner.fail(
        pc.red(
          t("commands.apply.adapter_failed", {
            name: adapterName,
            message: error.message,
          }),
        ),
      );
      preparationExitCode = Math.max(
        preparationExitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }

  if (preparationExitCode !== 0 || prepared.length !== adapterNames.length) {
    logger.warn(pc.yellow(t("commands.apply.batch_rolled_back")));
    process.exitCode = preparationExitCode || 1;
    return process.exitCode;
  }

  let results: ExecutionResult[];
  try {
    results = await executePrepared(prepared, Boolean(coreOptions.dryRun || coreOptions.check));
  } catch (error) {
    logger.error(pc.red(error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
    return 1;
  }

  const codes: number[] = [];
  for (let index = 0; index < prepared.length; index += 1) {
    try {
      codes.push(await runPreparedCoreAdapter(prepared[index], coreOptions, results[index]));
    } catch (error: any) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(
        pc.red(t("commands.apply.adapter_failed", {
          name: prepared[index].adapterName,
          message,
        })),
      );
      codes.push(typeof error?.exitCode === "number" ? error.exitCode : 1);
    }
  }
  // Pending files on one target must not mask a failed ownership check on another.
  const exitCode = codes.includes(1) ? 1 : Math.max(0, ...codes);
  process.exitCode = exitCode;
  return exitCode;
}

/**
 * Run a selected Adapter list. Normal multi-target applies are transactional
 * so preparation or write failure leaves every target at its pre-batch state.
 */
export async function runAdapterList(
  adapterNames: string[],
  config: MergedConfig,
  outputDir: string,
  coreOptions: RunCoreAdapterOptions = {},
  runtime: AdapterInstallRuntime = {},
): Promise<number> {
  const { allowed: trustedAdapters } = filterTrustedAdapters(
    adapterNames,
    config,
    new Set(),
    coreOptions.baseDir,
  );
  if (trustedAdapters.length !== adapterNames.length) {
    logger.warn(pc.yellow(selectionFailure(trustedAdapters)));
    process.exitCode = 1;
    return 1;
  }
  const readyAdapters = await ensureAdaptersInstalled(
    trustedAdapters,
    !coreOptions.frozen && !coreOptions.dryRun && !coreOptions.check,
    runtime,
  );
  if (readyAdapters.length === 0) {
    logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
    process.exitCode = 1;
    return 1;
  }
  if (adapterNames.length > 1 && readyAdapters.length !== adapterNames.length) {
    logger.warn(pc.yellow(t("commands.apply.batch_rolled_back")));
    process.exitCode = 1;
    return 1;
  }
  return runReadyAdapters(readyAdapters, config, outputDir, coreOptions);
}

async function runAdapters(
  config: MergedConfig,
  outputDir: string,
  options: RunCoreAdapterOptions & { frozen: boolean; all: boolean; requestedAdapters: string[] },
  runtime: AdapterInstallRuntime = {},
  registry?: CapabilityRegistry,
  onConflict?: (message: string) => void,
): Promise<number> {
  const coreOptions: RunCoreAdapterOptions = {
    ownership: options.ownership,
    frozen: options.frozen,
    dryRun: options.dryRun,
    check: options.check,
    artifactKind: options.artifactKind,
    scope: options.scope,
    userHome: options.userHome,
    baseDir: options.baseDir,
    skipUnsupported: options.skipUnsupported,
    registry,
  };
  const allowInstall = !options.frozen && !options.dryRun && !options.check;
  const warnedUntrusted = new Set<string>();
  const spinner = ora(t("commands.apply.finding_adapters")).start();
  const cwd = options.baseDir ?? process.cwd();
  const composition = runtime.composition ?? BUILTIN_ADAPTER_BOOTSTRAP;
  const discoveredPackages = options.frozen ? [] : await findAdapterPackageNames(cwd);
  const declaredExtensions = declaredExtensionsOf(config);
  const declaredPackages = declaredExtensions
    ? declaredExtensions.map((entry) => {
        const selector = adapterPackageName(entry);
        return { selector, packageName: resolveDeclaredPackageName(entry, cwd) };
      })
    : null;
  const declaredSelectors = declaredPackages
    ? [...new Set(declaredPackages.map((entry) => entry.selector))]
    : null;
  const declaredPackageNames = declaredPackages
    ? [...new Set(declaredPackages.map((entry) => entry.packageName))]
    : null;
  const configuredPackages = configuredAdapters(config, undefined, cwd, composition)
    .map(adapterPackageName);
  const current = !options.all && !options.requestedAdapters.length && !configuredPackages.length
    && options.scope !== "user" ? activeAgent([], process.env, undefined, composition) : undefined;
  const requested = current ? [current] : options.requestedAdapters;
  const requestedPackages = requested.map((selection) => adapterPackageName(resolveAdapterAlias(selection, cwd, composition)));
  const candidatePackages = declaredSelectors ?? [
    ...new Set([
      ...configuredPackages,
      ...requestedPackages,
      ...(options.all ? discoveredPackages : []),
    ]),
  ];
  const resolveCheck = runtime.canResolve ?? (name => canResolveAdapter(name, cwd));
  const catalog = loadAdapterCatalog(
    candidatePackages.filter((packageName) => resolveCheck(packageName)),
    cwd,
    {
      onConflict: declaredExtensions ? onConflict : undefined,
      onError: (packageName) => {
        logger.warn(pc.yellow(`Could not load Adapter package "${packageName}"`));
      },
    },
  );
  if (declaredExtensions) {
    filterTrustedAdapters(discoveredPackages, config, warnedUntrusted, cwd);
  }
  const resolveSelection = (selection: string): string =>
    catalog.resolve(selection) ?? resolveAdapterAlias(selection, cwd, composition);
  const requestedAdapters = [...new Set(requested.map(resolveSelection))];
  const availableAdapters = filterTrustedAdapters(
    catalog.selections(),
    config,
    warnedUntrusted,
    cwd,
  ).allowed;
  const loadedPackages = catalog.packageNames();
  const bootstrapCandidates = composition
    .filter((entry) => !declaredPackageNames || declaredPackageNames.includes(entry.packageName))
    .filter((entry) => hasNativeMarker(outputDir, entry.discovery))
    .map((entry) => entry.packageName)
    .filter((packageName) => !loadedPackages.includes(packageName));
  const detectedAdapters = [...new Set([...catalog.detect(outputDir), ...bootstrapCandidates])];
  const fallbackCandidates = declaredPackages
    ? [...new Set([
        ...availableAdapters,
        ...declaredPackages
          .filter((entry) => !loadedPackages.includes(entry.packageName))
          .map((entry) => entry.selector),
      ])]
    : [...new Set([
        ...discoveredPackages,
        ...composition.map((entry) => entry.packageName),
      ])];

  if (availableAdapters.length === 0) {
    spinner.warn(pc.yellow(t("commands.apply.no_adapters")));
    if (!options.all && requestedAdapters.length === 0) {
      const configured = configuredAdapters(config, catalog, cwd, composition);
      if (configured.length > 0) {
        return await runAdapterList(
          configured,
          config,
          outputDir,
          coreOptions,
          runtime,
        );
      }
      if (options.scope !== "user") {
        const footprintDetected = filterEnabledAdapters(
          detectedAdapters,
          config,
          catalog,
        );
        if (footprintDetected.length > 0) {
          logger.info(
            pc.cyan(
              t("commands.apply.auto_detected_adapters", {
                count: footprintDetected.length,
                names: footprintDetected.join(", "),
              }),
            ),
          );
          return await runAdapterList(
            footprintDetected,
            config,
            outputDir,
            coreOptions,
            runtime,
          );
        }
      }
      if (fallbackCandidates.length === 0) {
        logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
        return 1;
      }
      const manualSelected = await promptManualAdapterSelection(fallbackCandidates, catalog);
      if (manualSelected.length === 0) {
        logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
        return 1;
      }
      logger.info(
        pc.cyan(
          t("commands.apply.manual_selected_adapters", {
            count: manualSelected.length,
            names: manualSelected.join(", "),
          }),
        ),
      );
      return await runAdapterList(
        manualSelected,
        config,
        outputDir,
        coreOptions,
        runtime,
      );
    }

    if (requestedAdapters.length > 0) {
      return await runAdapterList(
        requestedAdapters,
        config,
        outputDir,
        coreOptions,
        runtime,
      );
    }

    if (options.all) {
      const detected = filterEnabledAdapters(
        detectedAdapters,
        config,
        catalog,
      );
      if (detected.length === 0) {
        logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
        return 1;
      }
      return await runAdapterList(detected, config, outputDir, coreOptions, runtime);
    }

    return 1;
  }

  let targetAdapters = options.all
    ? filterEnabledAdapters([...availableAdapters, ...bootstrapCandidates], config, catalog)
    : availableAdapters;
  if (!options.all) {
    if (requestedAdapters.length === 0) {
      const configured = configuredAdapters(config, catalog, cwd, composition);
      if (configured.length > 0) {
        const { allowed: trustedConfigured } = filterTrustedAdapters(
          configured,
          config,
          warnedUntrusted,
          cwd,
        );
        if (trustedConfigured.length !== configured.length) {
          spinner.fail(pc.red(selectionFailure(trustedConfigured)));
          process.exitCode = 1;
          return 1;
        }
        targetAdapters = trustedConfigured;
        logger.info(
          pc.cyan(
            t("commands.apply.configured_adapters", {
              count: trustedConfigured.length,
              names: trustedConfigured.join(", "),
            }),
          ),
        );
      } else if (options.scope === "user") {
        spinner.warn(pc.yellow(t("commands.apply.user_scope_requires_selection")));
        const manualSelected = await promptManualAdapterSelection(availableAdapters, catalog);
        if (manualSelected.length === 0) return 1;
        targetAdapters = manualSelected;
      } else {
        const detected = filterEnabledAdapters(
          detectedAdapters,
          config,
          catalog,
        );
        if (detected.length === 0) {
          spinner.warn(pc.yellow(t("commands.apply.no_adapter_detected")));
          const manualSelected = await promptManualAdapterSelection(
            availableAdapters,
            catalog,
          );
          if (manualSelected.length === 0) {
            logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
            return 1;
          }
          targetAdapters = manualSelected;
          logger.info(
            pc.cyan(
              t("commands.apply.manual_selected_adapters", {
                count: manualSelected.length,
                names: manualSelected.join(", "),
              }),
            ),
          );
        } else {
          targetAdapters = detected;
          logger.info(
            pc.cyan(
              t("commands.apply.auto_detected_adapters", {
                count: detected.length,
                names: detected.join(", "),
              }),
            ),
          );
        }
      }
    } else {
      const { allowed: trustedRequested } = filterTrustedAdapters(
        requestedAdapters,
        config,
        warnedUntrusted,
        cwd,
      );
      if (trustedRequested.length !== requestedAdapters.length) {
        spinner.fail(pc.red(selectionFailure(trustedRequested)));
        process.exitCode = 1;
        return 1;
      }
      let selected = trustedRequested;
      const unknown = selected.filter(
        (name) => !availableAdapters.includes(name),
      );
      if (unknown.length > 0) {
        const installedUnknown = await ensureAdaptersInstalled(
          unknown,
          allowInstall,
          runtime,
        );
        const stillUnknown = unknown.filter(
          (name) => !installedUnknown.includes(name),
        );
        if (stillUnknown.length > 0) {
          spinner.fail(
            pc.red(
              t("commands.apply.unknown_adapters", {
                unknown: stillUnknown.join(", "),
                available: availableAdapters.join(", "),
              }),
            ),
          );
          process.exitCode = 1;
          return 1;
        }
        selected = [...new Set([...selected, ...installedUnknown])];
      }
      targetAdapters = selected;
    }
  }

  const runnableAdapters = await ensureAdaptersInstalled(
    targetAdapters,
    allowInstall,
    { ...runtime, canResolve: resolveCheck },
  );
  if (runnableAdapters.length === 0) {
    spinner.fail(pc.red(t("commands.apply.no_adapter_selected")));
    process.exitCode = 1;
    return 1;
  }
  if (targetAdapters.length > 1 && runnableAdapters.length !== targetAdapters.length) {
    spinner.fail(pc.red(t("commands.apply.batch_rolled_back")));
    process.exitCode = 1;
    return 1;
  }

  spinner.succeed(
    pc.green(
      t("commands.apply.found_adapters", {
        count: runnableAdapters.length,
        names: runnableAdapters.join(", "),
      }),
    ),
  );

  return runReadyAdapters(runnableAdapters, config, outputDir, coreOptions);
}

export interface ApplyRuntime extends AdapterInstallRuntime {
  /** Empty-home render used to preview only the enrolled skill bundles. */
  personalSkillsOnly?: boolean;
  renderNames?: string[];
  /** Isolated user root injection for tests; CLI production uses os.homedir(). */
  userHome?: string;
}

export const handler = async (argv: Arguments, runtime: ApplyRuntime = {}) => {
  const move = parseMove(argv);
  if (argv.sync) {
    const actions = ["undo", "publish", "restore", "disconnect", "automatic", "accept-remote", "compare"];
    if (actions.filter(key => argv[key]).length > 1) throw new Error("Choose one personal sync action at a time.");
    if (["check", "from", "config", "watch", "all", "adapter", "scope", "artifact", "skip-unsupported"].some(key => argv[key]))
      throw new Error("--sync uses its bound repository, scope and targets.");
    const { sync } = await import("../personal-sync");
    return sync(argv);
  }
  const requestedAdapters = parseRequestedAdapters(
    (argv as Arguments<{ adapter?: string[] }>).adapter,
  );
  const from = typeof (argv as Arguments<{ from?: string }>).from === "string"
    ? String((argv as Arguments<{ from?: string }>).from).trim()
    : "";
  const configLocation = typeof (argv as Arguments<{ config?: string }>).config === "string"
    ? String((argv as Arguments<{ config?: string }>).config).trim()
    : "";
  const home = userHome(runtime.userHome);
  const workspace = workspaceRoot(process.cwd(), home);
  const configRoot = sourceRoot(configLocation, workspace);
  const applyOptions = {
    frozen: Boolean(argv.frozen),
    all: Boolean((argv as Arguments<{ all?: boolean }>).all),
    requestedAdapters: requestedAdapters,
    dryRun: Boolean((argv as Arguments<{ "dry-run"?: boolean }>)["dry-run"]),
    check: Boolean((argv as Arguments<{ check?: boolean }>).check),
    artifactKind: parseCliArtifact(argv),
    scope: (argv as Arguments<{ scope?: ApplyScope }>).scope ?? (workspace === home ? "user" as const : undefined),
    userHome: runtime.userHome ?? home,
    baseDir: configRoot,
    skipUnsupported: Boolean((argv as Arguments<{ "skip-unsupported"?: boolean }>)["skip-unsupported"]),
  };

  const starter = Boolean(argv["base-skills"]);
  const selection = starter || Array.isArray(argv.skill);
  if (move && (selection || runtime.personalSkillsOnly || runtime.renderNames || requestedAdapters.length !== 1))
    throw new Error("Choose one installed Adapter and the full source for a move.");
  if (selection && (applyOptions.all || argv.watch || from || applyOptions.artifactKind || applyOptions.skipUnsupported))
    throw new Error("Select skills separately from --all, --watch, --from, --artifact and --skip-unsupported.");
  if (selection) {
    const targets = new Set(requestedAdapters.map(name => resolveAdapterAlias(name, configRoot, runtime.composition)));
    if (!targets.size) throw new Error("Select at least one skill Adapter.");
    // runAdapterList performs the declared Extension and scope checks.
    applyOptions.requestedAdapters = [...targets];
  }

  const runApply = async (): Promise<number> => {
    logger.info(pc.bold(pc.blue(t("commands.apply.running"))));
    const readOnly = Boolean(move) || applyOptions.dryRun || applyOptions.check;
    const reportedConflicts = new Set<string>();
    const onConflict = (message: string) => {
      if (reportedConflicts.has(message)) return;
      reportedConflicts.add(message);
      logger.warn(message);
    };
    try {
      const frozen = applyOptions.frozen;
      if (frozen && fs.existsSync(path.join(configRoot, CONFIG_FILE)))
        assertCommitted(configRoot, path.join(configRoot, CONFIG_FILE));
      const config: MergedConfig = starter ? {} : await loadConfig(configRoot);
      const ownership = runtime.personalSkillsOnly ? undefined : {
        authored: new Map<string, string>(),
        home, runtimeDir: configRoot === workspace ? config.runtimeDir : undefined,
        composition: runtime.composition,
        source: starter ? "jue-preset-base" : configRoot,
        basePreset: starter || Boolean(config.presets?.includes("base")),
      };
      const configured = fs.existsSync(path.join(configRoot, CONFIG_FILE));
      if (!starter && configured) logger.debug(pc.dim(t("commands.apply.loaded_config")));


      let finalConfig: MergedConfig;
      let registry: CapabilityRegistry | undefined;
      const names = Array.isArray(argv.skill)
        ? new Set(argv.skill.map((await import("../personal-sync/skills")).skillName)) : undefined;
      if (starter) {
        if (frozen) throw new Error("Use the installed starter with --base-skills separately from --frozen.");
        const { loadAssetsFromDir } = await import("../preset");
        const { resolvePackageManifest } = await import("../package-resolver");
        const { packageDir } = resolvePackageManifest("jue-preset-base", [__dirname]);
        finalConfig = await loadAssetsFromDir(packageDir, new Set());
      } else if (from) {
        if (frozen) {
          throw new Error(t("commands.apply.from_frozen_error"));
        }
        const composition = runtime.composition ?? BUILTIN_ADAPTER_BOOTSTRAP;
        const source = sourceAdapterFor(from, config, configRoot, composition, onConflict);
        // Selectors can change spelling or resolve to a different provider between runs.
        if (ownership) {
          const { adapter, packageName, packageDir } = source;
          const identity = [fs.realpathSync(workspace), fs.realpathSync(configRoot), "project",
            packageName, fs.realpathSync(packageDir), adapter.id, adapter.metadata?.defaultArtifact ?? "project",
            adapter.metadata?.skillRoots?.project];
          Object.assign(ownership, {
            source: "direct:" + hashArtifactContent(JSON.stringify(identity)),
            provider: packageName + "#" + adapter.id,
          });
        }
        const compositionExtensions = composition
          .map((entry) => entry.packageName)
          .filter((packageName) => canResolveAdapter(packageName, configRoot));
        const extensions = config.extensions ?? compositionExtensions;
        registry = loadCapabilityRegistry(extensions, configRoot);
        const readContext = { artifactRoot: workspace, scope: "project" } as const;
        const context = { ...readContext, artifactKind: source.adapter.metadata?.defaultArtifact ?? "project" };
        const sourceAdapter = bindSelectedAdapterConversions(
          source.adapter, source.selection, configRoot, context, registry,
        );
        const tools: Record<string, Record<string, unknown>> = {};
        // Preserve native artifact detection when no contribution was bound.
        const canonical = await sourceAdapter.read({
          ...(sourceAdapter === source.adapter ? readContext : context), tools,
        });
        if (!hasSourceAssets(canonical) && !Object.keys(tools).length) {
          throw new Error(t("common.empty_source", { source: from }));
        }
        finalConfig = {
          ...canonical,
          extensions,
          targets: config.targets,
          tools: { ...tools, ...(config.tools ?? {}) },
        } as MergedConfig;
        // The native source reads this same file again on the next conversion.
        if (sourceAdapter.metadata?.readsProjectInstructions) {
          Object.defineProperty(finalConfig, PROJECT_INSTRUCTIONS, {
            value: { root: workspace, from: sourceAdapter.id },
          });
        }
        attachExtensionValues(finalConfig, canonical.extensions);
      } else {
        const checkPackage = frozen ? lockedPackages(configRoot) : undefined;
        if (checkPackage && !config.extensions?.length)
          throw new Error("Declare the required npm packages in extensions before running --frozen.");
        registry = loadCapabilityRegistry(config.extensions ?? [], configRoot, checkPackage);
        finalConfig = await resolveFinalConfig(config, {
          authored: ownership?.authored,
          composition: runtime.composition,
          frozen, checkPackage,
          selectedSkills: runtime.renderNames ? new Set(runtime.renderNames) : names,
          home,
          readOnly,
          configRoot,
          baseDir: configRoot,
          registry,
        });
        // A managed block still needs reconciliation when its last source disappears.
        if (!configured && !selection && !(PROJECT_INSTRUCTIONS in finalConfig) &&
            !hasSourceAssets(toCanonicalDocument(finalConfig))) {
          throw new Error(t("commands.apply.no_config_detected"));
        }
      }
      if (selection) {
        const declared = declaredExtensionsOf(finalConfig);
        const catalog = declared && loadAdapterCatalog(declared.map(adapterPackageName), configRoot, { onConflict });
        const targets = catalog
          ? [...new Set(requestedAdapters.map(name => catalog.resolve(name) ?? resolveAdapterAlias(name, configRoot, runtime.composition)))]
          : applyOptions.requestedAdapters;
        if (filterEnabledAdapters(targets, finalConfig, catalog || undefined).length !== targets.length)
          throw new Error("Selected Adapter is disabled.");
        const skills: NonNullable<MergedConfig["skills"]> = {};
        for (const name of names ?? Object.keys(finalConfig.skills ?? {})) {
          const skill = finalConfig.skills?.[name];
          if (!skill || !Object.prototype.hasOwnProperty.call(finalConfig.skills, name)) throw new Error("Missing skill: " + name);
          skills[name] = skill;
        }
        if (!Object.keys(skills).length) throw new Error("No skills selected.");
        return await runAdapterList(targets, { skills, extensions: finalConfig.extensions }, workspace, {
          ...applyOptions, ownership, baseDir: starter ? __dirname : configRoot, scope: applyOptions.scope ?? "project",
          artifactKind: "project", selectedSkills: true,
        }, { ...runtime, canResolve: runtime.canResolve ?? (name => canResolveAdapter(name, starter ? __dirname : configRoot)) });
      }
      registry ??= loadCapabilityRegistry(
        Array.isArray(finalConfig.extensions) ? finalConfig.extensions : [],
        configRoot,
      );

      if (runtime.renderNames?.length && finalConfig.skills) {
        const wanted = new Set(runtime.renderNames);
        finalConfig.skills = Object.fromEntries(Object.entries(finalConfig.skills).filter(([id]) => wanted.has(id)));
      }
      const executionConfig = runtime.personalSkillsOnly
        ? { skills: finalConfig.skills, targets: finalConfig.targets, extensions: finalConfig.extensions }
        : finalConfig;
      const exitCode = await runAdapters(
        executionConfig,
        workspace,
        // Resolve the full source without installing packages or applying unrelated changes.
        { ...applyOptions, dryRun: Boolean(move) || applyOptions.dryRun, ownership: ownership && { ...ownership, move } },
        runtime,
        registry,
        onConflict,
      );
      process.exitCode = exitCode;

      if (exitCode === 0) {
        logger.success(pc.bold(pc.green(t("commands.apply.finished"))));
      }
      return exitCode;
    } catch (error: any) {
      logger.error(t("commands.apply.failed", { message: error.message }));
      const exitCode = typeof error?.exitCode === "number" ? error.exitCode : 1;
      process.exitCode = exitCode;
      return exitCode;
    }
  };

  const initialExitCode = await runApply();
  if (initialExitCode !== 0) return;

  if (argv.watch) {
    logger.info(pc.cyan(t("commands.apply.watch_start")));

    const watchPaths = [CONFIG_FILE, "AGENTS.md", ASSET_DIR].map(file => path.join(configRoot, file));

    const watcher = chokidar.watch(watchPaths, {
      persistent: true,
      ignoreInitial: true,
      followSymlinks: false,
    });

    // Coalesce edits made during a run into one more pass instead of losing them.
    let isUpdating = false;
    let queued = false;
    const debouncedApply = async () => {
      queued = true;
      if (isUpdating) return;
      isUpdating = true;
      try {
        while (queued) {
          queued = false;
          logger.info(pc.yellow(t("commands.apply.watch_update")));
          await runApply();
        }
      } finally {
        isUpdating = false;
      }
    };

    watcher.on("change", debouncedApply);
    watcher.on("add", debouncedApply);
    watcher.on("unlink", debouncedApply);

    // Graceful Shutdown
    const cleanup = async () => {
      logger.info(pc.cyan(t("commands.apply.watch_stop")));
      await watcher.close();
      process.exit(process.exitCode ?? 0);
    };

    process.on("SIGINT", cleanup);
    process.on("SIGTERM", cleanup);

    // Keep process alive
    await new Promise(() => {});
  }
};
