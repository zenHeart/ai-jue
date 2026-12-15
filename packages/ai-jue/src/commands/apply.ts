import { buildDevDependencyInstallArgs, detectPackageManager, packageManagerExecutable, packageManagerSpawnOptions } from "../package-manager";
import { Arguments, CommandBuilder } from "yargs";
import path from "path";
import fs from "fs";
import chokidar from "chokidar";
import { spawnSync } from "child_process";
import { loadConfig, MergedConfig } from "../config";
import { resolveFinalConfig } from "../resolver";
import pc from "picocolors";
import ora from "ora";
import { createInterface } from "readline/promises";
import { logger } from "../logger";
import { initI18n, t } from "../i18n";
import { runInitFlow } from "./init";
import {
  applyExecutionBatch,
  type ApplyScope,
  type CapabilityRegistry,
  type ExecutionResult,
} from "ai-jue-core";
import {
  isTargetEnabled,
  resolveTargetSelection,
} from "../artifact-kind";
import {
  prepareCoreAdapter,
  runCoreAdapter,
  runPreparedCoreAdapter,
  RunCoreAdapterOptions,
  UnsupportedCapabilityError,
  type PreparedCoreAdapter,
} from "../core-apply";
import {
  loadAdapterSelection,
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
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../builtin-adapter-bootstrap";

export { BUILTIN_AUTO_INSTALL_ADAPTERS, resolveAdapterAlias } from "../adapter-discovery";

export const command = "apply";
export const describe = ""; // Managed in cli.ts for dynamic translation

export const builder: CommandBuilder = (yargs) => {
  return yargs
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
      description: t("commands.apply.adapter_describe"),
    })
    .option("adpater", {
      type: "string",
      array: true,
      description: "",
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
        defaultValue: "Path to ai.config.js or an asset repository directory",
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
      alias: "artifact-kind",
      type: "string",
      description: t("commands.apply.artifact_describe"),
    })
    .option("scope", {
      type: "string",
      choices: ["project", "user"] as const,
      description: t("commands.apply.scope_describe"),
    });
};

const CONFIG_SEARCH_PATHS = [
  "ai.config.js",
  "ai.config.cjs",
  "ai.config.json",
  ".airc.js",
  ".airc.cjs",
  ".airc.json",
  "jue.config.js",
  "jue.config.cjs",
  "jue.config.json",
  ".juerc.js",
  ".juerc.cjs",
  ".juerc.json",
];

export function parseRequestedAdapters(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  const expanded = list
    .flatMap((item) => String(item).split(","))
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => resolveAdapterAlias(item));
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
 * declared, or `null` when omitted (preserving backward-compatible
 * auto-discovery).
 */
export function getTrustedExtensions(config: MergedConfig): Set<string> | null {
  if (!Array.isArray(config.extensions)) {
    return null;
  }
  const trusted = new Set<string>();
  for (const entry of config.extensions) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    trusted.add(trimmed);
    trusted.add(resolveDeclaredPackageName(trimmed));
  }
  return trusted;
}

export function isExtensionTrusted(
  adapterName: string,
  config: MergedConfig,
): boolean {
  const trusted = getTrustedExtensions(config);
  if (trusted === null) return true;
  const packageName = adapterPackageName(adapterName);
  return trusted.has(packageName) || trusted.has(adapterPackageName(resolveAdapterAlias(packageName)));
}

/**
 * Gates discovered or requested Adapters against `config.extensions` when
 * declared, emitting a visible warning once for each unlisted package.
 */
export function filterTrustedAdapters(
  adapterNames: string[],
  config: MergedConfig,
  warned: Set<string> = new Set(),
): { allowed: string[]; blocked: string[] } {
  const trusted = getTrustedExtensions(config);
  if (trusted === null) {
    return { allowed: adapterNames, blocked: [] };
  }
  const allowed: string[] = [];
  const blocked: string[] = [];
  for (const adapterName of adapterNames) {
    const packageName = adapterPackageName(adapterName);
    if (trusted.has(packageName) || trusted.has(adapterPackageName(resolveAdapterAlias(packageName)))) {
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

function hasProjectConfig(cwd: string): boolean {
  if (
    CONFIG_SEARCH_PATHS.some((fileName) =>
      fs.existsSync(path.join(cwd, fileName)),
    )
  ) {
    return true;
  }

  const packageJsonPath = path.join(cwd, "package.json");
  if (!fs.existsSync(packageJsonPath)) {
    return false;
  }

  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
    return Boolean(pkg?.ai || pkg?.jue);
  } catch {
    return false;
  }
}

async function ensureConfigReadyForApply(allowInit: boolean): Promise<boolean> {
  const cwd = process.cwd();
  if (hasProjectConfig(cwd)) return true;

  logger.warn(pc.yellow(t("commands.apply.no_config_detected")));

  if (!allowInit) {
    logger.warn(pc.yellow(t("commands.apply.read_only_requires_config")));
    return false;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    logger.warn(pc.yellow(t("commands.apply.no_config_non_interactive")));
    return false;
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const answer = await rl.question(`${t("commands.apply.ask_init_before_apply")} `);
    if (answer.trim().toLowerCase() === "n") {
      logger.warn(pc.yellow(t("commands.apply.init_declined")));
      return false;
    }
  } finally {
    rl.close();
  }

  await runInitFlow({
    promptForAiDir: false,
    ensurePresetInstalled: true,
  });

  if (!hasProjectConfig(cwd)) {
    logger.warn(pc.yellow(t("commands.apply.init_not_completed")));
    return false;
  }

  logger.info(pc.green(t("commands.apply.init_completed_continue")));
  return true;
}

export interface AdapterInstallRuntime {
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
  if (!BUILTIN_AUTO_INSTALL_ADAPTERS.has(packageName)) {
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
    if (!BUILTIN_AUTO_INSTALL_ADAPTERS.has(packageName)) {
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

function canResolveAdapter(adapterName: string): boolean {
  const packageName = adapterPackageName(adapterName);
  const localPackageJson = path.join(
    path.resolve(process.cwd(), packageName),
    "package.json",
  );
  if (fs.existsSync(localPackageJson)) {
    return true;
  }
  try {
    require.resolve(packageName, {
      paths: [process.cwd(), __dirname],
    });
    return true;
  } catch {
    return false;
  }
}

function parseCliArtifact(argv: Arguments): string | undefined {
  const typed = argv as Arguments<{ artifact?: string; "artifact-kind"?: string }>;
  const raw = typed.artifact ?? typed["artifact-kind"];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function configuredAdapters(config: MergedConfig, catalog?: AdapterCatalog): string[] {
  return Object.entries(config.targets ?? {})
    .filter(([, selection]) => selection?.enabled !== false)
    .map(([name]) => catalog?.resolve(name) ?? resolveAdapterAlias(name));
}

async function runSingleAdapter(
  adapterName: string,
  config: MergedConfig,
  outputDir: string,
  coreOptions: RunCoreAdapterOptions = {},
): Promise<number> {
  if (!isExtensionTrusted(adapterName, config)) {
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
    return await runCoreAdapter(adapter, config, outputDir, coreOptions);
  } catch (error: any) {
    adapterSpinner.fail(
      pc.red(
        t("commands.apply.adapter_failed", {
          name: adapterName,
          message: error.message,
        }),
      ),
    );
    process.exitCode = typeof error?.exitCode === "number" ? error.exitCode : 1;
    throw error;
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
      if (!isExtensionTrusted(adapterName, config)) {
        throw new Error(`Adapter "${adapterName}" is not trusted by this project.`);
      }
      const adapter = loadAdapterSelection(adapterName, coreOptions.baseDir ?? process.cwd());
      prepared.push(await prepareCoreAdapter(adapter, config, outputDir, coreOptions));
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

  const results: ExecutionResult[] = applyExecutionBatch(
    prepared.map(({ artifactRoot, changes, scope }) => ({
      root: artifactRoot,
      changes,
      options: { expectedScope: scope },
    })),
  );

  let exitCode = 0;
  for (let index = 0; index < prepared.length; index += 1) {
    try {
      exitCode = Math.max(
        exitCode,
        await runPreparedCoreAdapter(prepared[index], coreOptions, results[index]),
      );
    } catch (error: any) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(
        pc.red(t("commands.apply.adapter_failed", {
          name: prepared[index].adapterName,
          message,
        })),
      );
      exitCode = Math.max(
        exitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }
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
  );
  const readyAdapters = await ensureAdaptersInstalled(
    trustedAdapters,
    !coreOptions.dryRun && !coreOptions.check,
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
  if (!coreOptions.dryRun && !coreOptions.check && readyAdapters.length > 1) {
    return runTransactionalAdapterList(readyAdapters, config, outputDir, coreOptions);
  }
  let exitCode = 0;
  let unsupportedCapability = false;
  for (const adapterName of readyAdapters) {
    try {
      exitCode = Math.max(
        exitCode,
        await runSingleAdapter(adapterName, config, outputDir, coreOptions),
      );
    } catch (error: any) {
      if (error instanceof UnsupportedCapabilityError) unsupportedCapability = true;
      exitCode = Math.max(
        exitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }
  const finalExitCode = unsupportedCapability ? 2 : exitCode;
  process.exitCode = finalExitCode;
  return finalExitCode;
}

async function runAdapters(
  config: MergedConfig,
  outputDir: string,
  options: RunCoreAdapterOptions & { all: boolean; requestedAdapters: string[] },
  runtime: AdapterInstallRuntime = {},
  registry?: CapabilityRegistry,
): Promise<number> {
  const coreOptions: RunCoreAdapterOptions = {
    dryRun: options.dryRun,
    check: options.check,
    artifactKind: options.artifactKind,
    scope: options.scope,
    userHome: options.userHome,
    baseDir: options.baseDir,
    skipUnsupported: options.skipUnsupported,
    registry,
  };
  const allowInstall = !options.dryRun && !options.check;
  const warnedUntrusted = new Set<string>();
  const spinner = ora(t("commands.apply.finding_adapters")).start();
  const cwd = options.baseDir ?? process.cwd();
  const discoveredPackages = await findAdapterPackageNames(cwd);
  const declaredExtensions = Array.isArray(config.extensions)
    ? config.extensions
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter(Boolean)
    : null;
  const declaredPackages = declaredExtensions
    ? declaredExtensions.map((entry) => {
        const selector = adapterPackageName(resolveAdapterAlias(entry, cwd));
        return { selector, packageName: resolveDeclaredPackageName(entry, cwd) };
      })
    : null;
  const declaredSelectors = declaredPackages
    ? [...new Set(declaredPackages.map((entry) => entry.selector))]
    : null;
  const declaredPackageNames = declaredPackages
    ? [...new Set(declaredPackages.map((entry) => entry.packageName))]
    : null;
  const configuredPackages = Object.entries(config.targets ?? {})
    .filter(([, selection]) => selection?.enabled !== false)
    .map(([name]) => adapterPackageName(resolveAdapterAlias(name, cwd)));
  const requestedPackages = options.requestedAdapters.map((selection) =>
    adapterPackageName(resolveAdapterAlias(selection, cwd)),
  );
  const candidatePackages = declaredSelectors ?? [
    ...new Set([
      ...configuredPackages,
      ...requestedPackages,
      ...(options.all ? discoveredPackages : []),
    ]),
  ];
  const resolveCheck = runtime.canResolve ?? canResolveAdapter;
  const catalog = loadAdapterCatalog(
    candidatePackages.filter((packageName) => resolveCheck(packageName)),
    cwd,
    {
      onError: (packageName) => {
        logger.warn(pc.yellow(`Could not load Adapter package "${packageName}"`));
      },
    },
  );
  if (declaredExtensions) {
    filterTrustedAdapters(discoveredPackages, config, warnedUntrusted);
  }
  const resolveSelection = (selection: string): string =>
    catalog.resolve(selection) ?? resolveAdapterAlias(selection, cwd);
  const requestedAdapters = [...new Set(options.requestedAdapters.map(resolveSelection))];
  const availableAdapters = filterTrustedAdapters(
    catalog.selections(),
    config,
    warnedUntrusted,
  ).allowed;
  const loadedPackages = catalog.packageNames();
  const bootstrapCandidates = BUILTIN_ADAPTER_BOOTSTRAP
    .filter((entry) => !declaredPackageNames || declaredPackageNames.includes(entry.packageName))
    .filter((entry) => entry.discovery.some((relativePath) =>
      fs.existsSync(path.join(cwd, relativePath)),
    ))
    .map((entry) => entry.packageName)
    .filter((packageName) => !loadedPackages.includes(packageName));
  const detectedAdapters = [...new Set([...catalog.detect(cwd), ...bootstrapCandidates])];
  const fallbackCandidates = declaredPackages
    ? [...new Set([
        ...availableAdapters,
        ...declaredPackages
          .filter((entry) => !loadedPackages.includes(entry.packageName))
          .map((entry) => entry.selector),
      ])]
    : [...new Set([
        ...discoveredPackages,
        ...BUILTIN_ADAPTER_BOOTSTRAP.map((entry) => entry.packageName),
      ])];

  if (availableAdapters.length === 0) {
    spinner.warn(pc.yellow(t("commands.apply.no_adapters")));
    if (!options.all && requestedAdapters.length === 0) {
      const configured = configuredAdapters(config, catalog);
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
      const configured = configuredAdapters(config, catalog);
      if (configured.length > 0) {
        const { allowed: trustedConfigured } = filterTrustedAdapters(
          configured,
          config,
          warnedUntrusted,
        );
        if (trustedConfigured.length === 0) {
          spinner.fail(pc.red(t("commands.apply.no_adapter_selected")));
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
      );
      if (trustedRequested.length === 0) {
        spinner.fail(pc.red(t("commands.apply.no_adapter_selected")));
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
    runtime,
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

  if (!coreOptions.dryRun && !coreOptions.check && runnableAdapters.length > 1) {
    return runTransactionalAdapterList(runnableAdapters, config, outputDir, coreOptions);
  }

  let exitCode = 0;
  let unsupportedCapability = false;
  for (const adapterName of runnableAdapters) {
    try {
      exitCode = Math.max(
        exitCode,
        await runSingleAdapter(adapterName, config, outputDir, coreOptions),
      );
    } catch (error: any) {
      if (error instanceof UnsupportedCapabilityError) unsupportedCapability = true;
      exitCode = Math.max(
        exitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }
  const finalExitCode = unsupportedCapability ? 2 : exitCode;
  process.exitCode = finalExitCode;
  return finalExitCode;
}

export interface ApplyRuntime extends AdapterInstallRuntime {
  /** Empty-home render used to preview only the enrolled skill bundles. */
  personalSkillsOnly?: boolean;
  /** Isolated user root injection for tests; CLI production uses os.homedir(). */
  userHome?: string;
}

export const handler = async (argv: Arguments, runtime: ApplyRuntime = {}) => {
  if (argv.sync) {
    const actions = ["undo", "publish", "restore", "disconnect", "automatic", "accept-remote", "compare"];
    if (actions.filter(key => argv[key]).length > 1) throw new Error("Choose one personal sync action at a time.");
    if (["check", "from", "config", "watch", "all", "adapter", "scope", "artifact", "skip-unsupported"].some(key => argv[key]))
      throw new Error("--sync uses its bound repository, scope and targets.");
    const { sync } = await import("../personal-sync");
    return sync(argv);
  }
  const runtimeLang =
    typeof (argv as Arguments<{ lang?: string }>).lang === "string"
      ? String((argv as Arguments<{ lang?: string }>).lang).trim()
      : "";
  const typoAdapters = parseRequestedAdapters(
    (argv as Arguments<{ adpater?: string[] }>).adpater,
  );
  if (typoAdapters.length > 0) {
    logger.warn(pc.yellow(t("commands.apply.adapter_typo_option")));
  }
  const requestedAdapters = parseRequestedAdapters(
    (argv as Arguments<{ adapter?: string[] }>).adapter,
  );
  const mergedRequestedAdapters = [...new Set([...requestedAdapters, ...typoAdapters])];
  const from = typeof (argv as Arguments<{ from?: string }>).from === "string"
    ? String((argv as Arguments<{ from?: string }>).from).trim()
    : "";
  const configLocation = typeof (argv as Arguments<{ config?: string }>).config === "string"
    ? String((argv as Arguments<{ config?: string }>).config).trim()
    : "";
  const resolvedConfigLocation = configLocation ? path.resolve(configLocation) : "";
  const configRoot = resolvedConfigLocation
    ? fs.existsSync(resolvedConfigLocation) && fs.statSync(resolvedConfigLocation).isDirectory()
      ? resolvedConfigLocation
      : path.dirname(resolvedConfigLocation)
    : process.cwd();
  const applyOptions = {
    all: Boolean((argv as Arguments<{ all?: boolean }>).all),
    requestedAdapters: mergedRequestedAdapters,
    dryRun: Boolean((argv as Arguments<{ "dry-run"?: boolean }>)["dry-run"]),
    check: Boolean((argv as Arguments<{ check?: boolean }>).check),
    artifactKind: parseCliArtifact(argv),
    scope: (argv as Arguments<{ scope?: ApplyScope }>).scope,
    userHome: runtime.userHome,
    baseDir: configRoot,
    skipUnsupported: Boolean((argv as Arguments<{ "skip-unsupported"?: boolean }>)["skip-unsupported"]),
  };

  const starter = Boolean(argv["base-skills"]);
  const selection = starter || Array.isArray(argv.skill);
  if (selection && (applyOptions.all || argv.watch || from || applyOptions.artifactKind || applyOptions.skipUnsupported))
    throw new Error("Select skills separately from --all, --watch, --from, --artifact and --skip-unsupported.");
  if (selection) {
    const { targetName } = await import("../personal-sync/skills");
    if (mergedRequestedAdapters.length !== 1) throw new Error("Select --adapter codex or --adapter claude.");
    targetName(mergedRequestedAdapters[0].replace(/^ai-jue-adapter-/, ""));
  }

  const runApply = async (): Promise<number> => {
    logger.info(pc.bold(pc.blue(t("commands.apply.running"))));
    const readOnly = applyOptions.dryRun || applyOptions.check;
    if (!selection && !from && !configLocation) {
      const configReady = await ensureConfigReadyForApply(!readOnly);
      if (!configReady) {
        process.exitCode = 1;
        return 1;
      }
    }

    const configEntries = [
      "ai.config.js",
      "ai.config.cjs",
      "jue.config.js",
      "jue.config.cjs",
      ".airc.js",
      ".airc.cjs",
      ".juerc.js",
      ".juerc.cjs",
    ];
    for (const entry of configEntries) {
      try {
        const configPath = path.join(process.cwd(), entry);
        delete require.cache[require.resolve(configPath)];
      } catch (e) {
        // Ignore if file not found or not cached
      }
    }

    try {
      // A directory of captured skills must not inherit executable config from a parent.
      const directorySource = !configLocation || (selection && fs.statSync(resolvedConfigLocation).isDirectory());
      const config: MergedConfig = starter || (selection && directorySource && !hasProjectConfig(configRoot))
        ? {} : await loadConfig(configLocation || undefined);
      if (runtimeLang) {
        config.language = runtimeLang;
      } else if (!process.env.AI_JUE_LANG && config.language) {
        await initI18n(config.language);
      }
      logger.debug(pc.dim(t("commands.apply.loaded_config")));

      const frozen = Boolean((argv as Arguments<{ frozen?: boolean }>).frozen);
      let finalConfig: MergedConfig;
      let registry: CapabilityRegistry | undefined;
      const names = Array.isArray(argv.skill)
        ? new Set(argv.skill.map((await import("../personal-sync/skills")).skillName)) : undefined;
      if (starter) {
        if (frozen) throw new Error("Use the installed starter with --base-skills separately from --frozen.");
        const { loadAssetsFromDir, resolveContentLanguage } = await import("../preset");
        const { resolvePackageManifest } = await import("../package-resolver");
        const { packageDir } = resolvePackageManifest("jue-preset-base", [__dirname]);
        finalConfig = await loadAssetsFromDir(packageDir, resolveContentLanguage(runtimeLang), new Set());
      } else if (from) {
        if (frozen) {
          throw new Error(t("commands.apply.from_frozen_error"));
        }
        const sourceAdapter = loadAdapterSelection(
          resolveAdapterAlias(from, process.cwd()),
          process.cwd(),
        );
        const tools: Record<string, Record<string, unknown>> = {};
        const canonical = await sourceAdapter.read({
          artifactRoot: process.cwd(),
          scope: "project",
          tools,
        });
        const builtinExtensions = BUILTIN_ADAPTER_BOOTSTRAP
          .map((entry) => entry.packageName)
          .filter((packageName) => canResolveAdapter(packageName));
        finalConfig = {
          ...canonical,
          extensions: config.extensions ?? builtinExtensions,
          targets: config.targets,
          tools: { ...tools, ...(config.tools ?? {}) },
          language: runtimeLang || config.language,
        } as MergedConfig;
      } else {
        finalConfig = await resolveFinalConfig(config, {
          frozen,
          selectedSkills: names,
          persistLock: !selection && !readOnly && !frozen,
          readOnly,
          configRoot,
          baseDir: configRoot,
          registry: loadCapabilityRegistry(
            Array.isArray(config.extensions) ? config.extensions : [],
            configRoot,
          ),
        });
      }
      if (selection) {
        const [target] = mergedRequestedAdapters;
        if (!filterEnabledAdapters([target], finalConfig).length) throw new Error("Selected Adapter is disabled.");
        const skills: NonNullable<MergedConfig["skills"]> = {};
        for (const name of names ?? Object.keys(finalConfig.skills ?? {})) {
          const skill = finalConfig.skills?.[name];
          if (!skill || !Object.prototype.hasOwnProperty.call(finalConfig.skills, name)) throw new Error("Missing skill: " + name);
          skills[name] = skill;
        }
        if (!Object.keys(skills).length) throw new Error("No skills selected.");
        return await runAdapterList([target], { skills, extensions: finalConfig.extensions }, process.cwd(), {
          ...applyOptions, baseDir: starter ? __dirname : process.cwd(), scope: applyOptions.scope ?? "project",
          artifactKind: "project", selectedSkills: true,
        }, starter ? { ...runtime, canResolve: name => Boolean(require.resolve(name, { paths: [__dirname] })) } : runtime);
      }
      registry = loadCapabilityRegistry(
        Array.isArray(finalConfig.extensions) ? finalConfig.extensions : [],
        configRoot,
      );

      const executionConfig = runtime.personalSkillsOnly
        ? { skills: finalConfig.skills, targets: finalConfig.targets, language: finalConfig.language, extensions: finalConfig.extensions }
        : finalConfig;
      const exitCode = await runAdapters(
        executionConfig,
        process.cwd(),
        applyOptions,
        runtime,
        registry,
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

    const watchPaths = [
      path.join(process.cwd(), "ai.config.js"),
      path.join(process.cwd(), "ai.config.cjs"),
      path.join(process.cwd(), "ai.config.json"),
      path.join(process.cwd(), ".airc.js"),
      path.join(process.cwd(), ".airc.cjs"),
      path.join(process.cwd(), ".airc.json"),
      path.join(process.cwd(), "jue.config.js"),
      path.join(process.cwd(), "jue.config.cjs"),
      path.join(process.cwd(), "jue.config.json"),
      path.join(process.cwd(), ".juerc.js"),
      path.join(process.cwd(), ".juerc.cjs"),
      path.join(process.cwd(), ".juerc.json"),
      path.join(process.cwd(), "AGENTS.md"),
      path.join(process.cwd(), ".ai"),
      path.join(process.cwd(), ".jue"),
    ];

    const watcher = chokidar.watch(watchPaths, {
      persistent: true,
      ignoreInitial: true,
    });

    let isUpdating = false;
    const debouncedApply = async () => {
      if (isUpdating) return;
      isUpdating = true;
      logger.info(pc.yellow(t("commands.apply.watch_update")));
      await runApply();
      isUpdating = false;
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
