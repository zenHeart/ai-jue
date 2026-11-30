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
import type { ApplyScope } from "ai-jue-core";
import type { CapabilityRegistry } from "ai-jue-core";
import {
  isTargetEnabled,
  resolveTargetSelection,
} from "../artifact-kind";
import {
  runCoreAdapter,
  RunCoreAdapterOptions,
} from "../core-apply";
import {
  assertExtensionPackageCompatible,
  loadExtensionGuarded,
  loadExtensionAdapterGuarded,
  loadCapabilityRegistry,
  resolveExtensionPackage,
} from "../extension-loader";

export const command = "apply";
export const describe = ""; // Managed in cli.ts for dynamic translation

export const builder: CommandBuilder = (yargs) => {
  return yargs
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

/**
 * Compatibility aliases kept for existing `--adapter claude-code` projects.
 * New targets are resolved from their Adapter metadata or the package naming
 * convention and do not require another CLI table entry.
 */
const LEGACY_ADAPTER_ALIAS_MAP: Record<string, string> = {
  "claude-code": "ai-jue-adapter-claude",
<<<<<<< HEAD
  cursor: "ai-jue-adapter-cursor",
  openclaw: "ai-jue-adapter-openclaw",
  hermes: "ai-jue-adapter-hermes",
};
const KNOWN_ADAPTERS = [...new Set(Object.values(ADAPTER_ALIAS_MAP))];

/**
 * Only the repository's built-in Adapter packages may be auto-installed during
 * `jue apply`. Any package outside this set must be installed manually by the
 * user.
 */
export const BUILTIN_AUTO_INSTALL_ADAPTERS: ReadonlySet<string> = new Set(
  KNOWN_ADAPTERS,
);

const ADAPTER_INDICATORS: Record<string, string[]> = {
  "ai-jue-adapter-codex": [
    "AGENTS.md",
    ".agents/skills",
    ".codex",
  ],
  "ai-jue-adapter-cursor": [
    ".cursor",
  ],
  "ai-jue-adapter-claude": [
    ".claude",
    "CLAUDE.md",
  ],
  "ai-jue-adapter-openclaw": [
    "openclaw.json",
  ],
  "ai-jue-adapter-hermes": [
    // Not `config.yaml`: that filename is common across many unrelated
    // tools (Docusaurus, mkdocs, Ansible, Serverless, etc.) and would
    // false-positive-detect Hermes on unrelated projects, silently
    // triggering an `npm install -D ai-jue-adapter-hermes` and an apply
    // run against files it was never meant to read. `MEMORY.md` matches
    // the specificity of the other Adapters' indicators (e.g. `CLAUDE.md`).
    "MEMORY.md",
  ],
=======
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
};

export function resolveAdapterAlias(name: string): string {
  const normalized = name.trim();
  if (!normalized) return normalized;
  const separator = normalized.indexOf("#");
  if (separator > 0 && separator < normalized.length - 1) {
    const packageName = resolveAdapterAlias(normalized.slice(0, separator));
    return `${packageName}#${normalized.slice(separator + 1)}`;
  }
  const lower = normalized.toLowerCase();
  if (LEGACY_ADAPTER_ALIAS_MAP[lower]) return LEGACY_ADAPTER_ALIAS_MAP[lower];
  if (normalized.startsWith("ai-jue-adapter-") || normalized.includes("/")) {
    return normalized;
  }
  return `ai-jue-adapter-${normalized}`;
}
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
): string[] {
  return adapterNames.filter((selection) => {
    const separator = selection.indexOf("#");
    if (separator <= 0) return isTargetEnabled(config, selection);
    const packageName = selection.slice(0, separator);
    const adapterId = selection.slice(separator + 1);
    return isTargetEnabled(config, packageName) && isTargetEnabled(config, adapterId);
  });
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
    trusted.add(resolveAdapterAlias(trimmed));
  }
  return trusted;
}

export function isExtensionTrusted(
  adapterName: string,
  config: MergedConfig,
): boolean {
  const trusted = getTrustedExtensions(config);
  if (trusted === null) return true;
  return trusted.has(adapterName) || trusted.has(resolveAdapterAlias(adapterName));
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
    if (trusted.has(adapterName) || trusted.has(resolveAdapterAlias(adapterName))) {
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

function autoDetectAdapters(
  discoveredAdapters: string[],
  cwd: string,
): string[] {
  return discoveredAdapters.filter((adapterName) => {
    const indicators = discoverAdapterIndicators(adapterName, cwd);
    if (!indicators || indicators.length === 0) return false;
    return indicators.some((relativePath) =>
      fs.existsSync(path.join(cwd, relativePath)),
    );
  });
}

function discoverAdapterIndicators(adapterName: string, cwd: string): string[] {
  try {
    const packageName = adapterPackageName(adapterName);
    const resolved = resolveExtensionPackage(packageName, cwd);
    if (resolved.issues.length > 0) return [];
    const definition = loadExtensionGuarded(resolved.entryPath);
    const requestedId = adapterIdFromSelection(adapterName);
    const normalizedId = requestedId?.toLowerCase();
    return definition.adapters
      .filter((adapter) =>
        !requestedId ||
        adapter.id === requestedId ||
        adapter.metadata?.aliases?.some((alias) => alias.toLowerCase() === normalizedId),
      )
      .flatMap((adapter) => adapter.metadata?.discovery ?? []);
  } catch {
    return [];
  }
}

function adapterPackageName(selection: string): string {
  const separator = selection.indexOf("#");
  return separator > 0 ? selection.slice(0, separator) : selection;
}

function adapterIdFromSelection(selection: string): string | undefined {
  const separator = selection.indexOf("#");
  return separator > 0 && separator < selection.length - 1
    ? selection.slice(separator + 1)
    : undefined;
}

function toAdapterShortName(adapterName: string): string {
  const prefix = "ai-jue-adapter-";
  return adapterName.startsWith(prefix)
    ? adapterName.slice(prefix.length)
    : adapterName;
}

function parseManualSelection(
  raw: string,
  discoveredAdapters: string[],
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
      const normalized = token.toLowerCase();
      const aliased = resolveAdapterAlias(normalized);
      return (
        aliased !== normalized
          ? aliased
          : discoveredAdapters.find(
              (name) =>
                name === token || toAdapterShortName(name) === normalized,
            )
      );
    })
    .filter((item): item is string => Boolean(item));

  return [...new Set(resolved)];
}

async function promptManualAdapterSelection(
  discoveredAdapters: string[],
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
      return parseManualSelection(answer, discoveredAdapters);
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

function findAdapters(config: MergedConfig): string[] {
  const explicitExtensions = (config.extensions ?? [])
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (explicitExtensions.length > 0) {
    return [...new Set(explicitExtensions)];
  }

  // Target keys are an explicit trust and selection boundary when no
  // Extension list is present. Discovery never imports arbitrary installed
  // `ai-jue-adapter-*` packages.
  return [...new Set(
    Object.entries(config.targets ?? {})
      .filter(([, selection]) => selection?.enabled !== false)
      .map(([name]) => adapterPackageName(resolveAdapterAlias(name))),
  )];
}

export interface AdapterInstallRuntime {
  /** Injectable spawnSync hook for tests verifying auto-install guards. */
  spawnSync?: typeof spawnSync;
  /** Injectable resolution check for tests simulating missing packages. */
  canResolve?: (adapterName: string) => boolean;
}

function detectPackageManager(): "npm" | "pnpm" | "yarn" {
  if (fs.existsSync(path.join(process.cwd(), "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(process.cwd(), "yarn.lock"))) return "yarn";
  return "npm";
}

<<<<<<< HEAD
function buildInstallArgs(
  pm: "npm" | "pnpm" | "yarn",
  adapterName: string,
): string[] {
  if (pm === "npm") {
    return ["install", "-D", "--ignore-scripts", adapterName];
  }
  return ["add", "-D", "--ignore-scripts", adapterName];
}

function installAdapterPackage(
  adapterName: string,
  runtime: AdapterInstallRuntime = {},
): boolean {
  if (!BUILTIN_AUTO_INSTALL_ADAPTERS.has(adapterName)) {
    return false;
  }
  const pm = detectPackageManager();
  const args = buildInstallArgs(pm, adapterName);
  const runSpawn = runtime.spawnSync ?? spawnSync;
=======
function installAdapterPackage(adapterName: string): boolean {
  const packageName = adapterPackageName(adapterName);
  const pm = detectPackageManager();
  const argsByPm: Record<string, string[]> = {
    npm: ["install", "-D", packageName],
    pnpm: ["add", "-D", packageName],
    yarn: ["add", "-D", packageName],
  };
  const args = argsByPm[pm];
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  logger.info(
    t("commands.apply.installing_adapter", {
      packageName: adapterName,
      command: `${pm} ${args.join(" ")}`,
    }),
  );
  const result = runSpawn(pm, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    env: process.env,
  });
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
    if (resolveCheck(adapterName)) {
      ready.push(adapterName);
      continue;
    }
    if (!allowInstall) {
      logger.warn(
        pc.yellow(t("commands.apply.read_only_missing_adapter", { packageName: adapterName })),
      );
      continue;
    }
    if (!BUILTIN_AUTO_INSTALL_ADAPTERS.has(adapterName)) {
      const pm = detectPackageManager();
      const args = buildInstallArgs(pm, adapterName);
      logger.warn(
        pc.yellow(
          t("commands.apply.auto_install_blocked", {
            packageName: adapterName,
            command: `${pm} ${args.join(" ")}`,
          }),
        ),
      );
      continue;
    }
    const installed = installAdapterPackage(adapterName, runtime);
    if (installed && resolveCheck(adapterName)) {
      logger.success(
        t("commands.apply.installed_adapter", { packageName: adapterName }),
      );
      ready.push(adapterName);
    } else {
      logger.warn(
        t("commands.apply.install_adapter_failed", { packageName: adapterName }),
      );
    }
  }
  return ready;
}

function canResolveAdapter(adapterName: string): boolean {
  const localPackageJson = path.join(
    path.resolve(process.cwd(), adapterName),
    "package.json",
  );
  if (fs.existsSync(localPackageJson)) {
    return true;
  }
  try {
    require.resolve(adapterPackageName(adapterName), {
      paths: [process.cwd(), __dirname],
    });
    return true;
  } catch {
    return false;
  }
}

<<<<<<< HEAD
function discoverAvailableAdapters(
  discoveredAdapters: string[],
  config: MergedConfig,
  resolveCheck: (adapterName: string) => boolean = canResolveAdapter,
): string[] {
  const resolvableKnownAdapters = KNOWN_ADAPTERS.filter((name) =>
    resolveCheck(name),
  );
  const resolvableDeclaredExtensions = Array.isArray(config.extensions)
    ? config.extensions
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => resolveAdapterAlias(entry))
        .filter((entry) => resolveCheck(entry))
    : [];
  return [
    ...new Set([
      ...discoveredAdapters,
      ...resolvableKnownAdapters,
      ...resolvableDeclaredExtensions,
    ]),
  ];
=======
function discoverAvailableAdapters(discoveredAdapters: string[]): string[] {
  const selections: string[] = [];
  for (const packageName of discoveredAdapters) {
    try {
      const resolved = resolveExtensionPackage(packageName, process.cwd());
      if (resolved.issues.length > 0) {
        selections.push(packageName);
        continue;
      }
      const definition = loadExtensionGuarded(resolved.entryPath);
      if (definition.adapters.length === 0) continue;
      if (definition.adapters.length === 1) {
        selections.push(packageName);
      } else {
        selections.push(...definition.adapters.map((adapter) => `${packageName}#${adapter.id}`));
      }
    } catch {
      selections.push(packageName);
    }
  }
  return [...new Set(selections)];
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
}

function parseCliArtifact(argv: Arguments): string | undefined {
  const typed = argv as Arguments<{ artifact?: string; "artifact-kind"?: string }>;
  const raw = typed.artifact ?? typed["artifact-kind"];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function configuredAdapters(config: MergedConfig): string[] {
  return Object.entries(config.targets ?? {})
    .filter(([, selection]) => selection?.enabled !== false)
    .map(([name]) => resolveAdapterAlias(name));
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
    const resolved = resolveExtensionPackage(adapterPackageName(adapterName), process.cwd());
    assertExtensionPackageCompatible(resolved);
    const adapter = loadExtensionAdapterGuarded(resolved.entryPath, adapterIdFromSelection(adapterName));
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

/**
 * Run one Adapter per iteration with per-Adapter failure isolation: a
 * failing Adapter is reported (runSingleAdapter) and its exit code is
 * aggregated, but it must not skip the rest of an `--all` batch — otherwise
 * one broken Adapter silently leaves every later target un-applied.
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
  let exitCode = 0;
  for (const adapterName of readyAdapters) {
    try {
      exitCode = Math.max(
        exitCode,
        await runSingleAdapter(adapterName, config, outputDir, coreOptions),
      );
    } catch (error: any) {
      exitCode = Math.max(
        exitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }
  return exitCode;
}

async function runAdapters(
  config: MergedConfig,
  outputDir: string,
<<<<<<< HEAD
  options: RunCoreAdapterOptions & { all: boolean; requestedAdapters: string[] },
  runtime: AdapterInstallRuntime = {},
=======
  options: RunCoreAdapterOptions & { all: boolean; requestedAdapters: string[]; registry: CapabilityRegistry },
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
): Promise<number> {
  const coreOptions: RunCoreAdapterOptions = {
    dryRun: options.dryRun,
    check: options.check,
    artifactKind: options.artifactKind,
    scope: options.scope,
    userHome: options.userHome,
    registry: options.registry,
  };
  const allowInstall = !options.dryRun && !options.check;
  const warnedUntrusted = new Set<string>();
  const spinner = ora(t("commands.apply.finding_adapters")).start();
<<<<<<< HEAD
  const discoveredAdapters = await findAdapters();
  const rawAvailableAdapters = discoverAvailableAdapters(
    discoveredAdapters,
    config,
    runtime.canResolve,
  );
  const { allowed: availableAdapters } = filterTrustedAdapters(
    rawAvailableAdapters,
    config,
    warnedUntrusted,
  );

  const fallbackCandidates = Array.isArray(config.extensions)
    ? [
        ...new Set(
          config.extensions
            .filter((entry): entry is string => typeof entry === "string")
            .map((entry) => entry.trim())
            .filter(Boolean)
            .map((entry) => resolveAdapterAlias(entry)),
        ),
      ]
    : KNOWN_ADAPTERS;
=======
  const discoveredAdapters = findAdapters(config);
  const availableAdapters = discoverAvailableAdapters(discoveredAdapters);
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

  if (availableAdapters.length === 0) {
    spinner.warn(pc.yellow(t("commands.apply.no_adapters")));
    if (!options.all && options.requestedAdapters.length === 0) {
      const configured = configuredAdapters(config);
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
<<<<<<< HEAD
          autoDetectAdapters(fallbackCandidates, process.cwd()),
=======
          autoDetectAdapters(availableAdapters, process.cwd()),
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
          config,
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
<<<<<<< HEAD
      if (fallbackCandidates.length === 0) {
        logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
        return 1;
      }
      const manualSelected = await promptManualAdapterSelection(fallbackCandidates);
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
=======
      logger.warn(pc.yellow(t("commands.apply.no_adapter_selected")));
      return 1;
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
    }

    if (options.requestedAdapters.length > 0) {
      return await runAdapterList(
        options.requestedAdapters,
        config,
        outputDir,
        coreOptions,
        runtime,
      );
    }

    if (options.all) {
      return await runAdapterList(
<<<<<<< HEAD
        filterEnabledAdapters(fallbackCandidates, config),
=======
        filterEnabledAdapters(availableAdapters, config),
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
        config,
        outputDir,
        coreOptions,
        runtime,
      );
    }

    return 1;
  }

  let targetAdapters = options.all
    ? filterEnabledAdapters(availableAdapters, config)
    : availableAdapters;
  if (!options.all) {
    if (options.requestedAdapters.length === 0) {
      const configured = configuredAdapters(config);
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
        const manualSelected = await promptManualAdapterSelection(availableAdapters);
        if (manualSelected.length === 0) return 1;
        targetAdapters = manualSelected;
      } else {
        const detected = filterEnabledAdapters(
          autoDetectAdapters(availableAdapters, process.cwd()),
          config,
        );
        if (detected.length === 0) {
          spinner.warn(pc.yellow(t("commands.apply.no_adapter_detected")));
          const manualSelected = await promptManualAdapterSelection(
            availableAdapters,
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
        options.requestedAdapters,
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

  spinner.succeed(
    pc.green(
      t("commands.apply.found_adapters", {
        count: runnableAdapters.length,
        names: runnableAdapters.join(", "),
      }),
    ),
  );

  let exitCode = 0;
  for (const adapterName of runnableAdapters) {
    try {
      exitCode = Math.max(
        exitCode,
        await runSingleAdapter(adapterName, config, outputDir, coreOptions),
      );
    } catch (error: any) {
      exitCode = Math.max(
        exitCode,
        typeof error?.exitCode === "number" ? error.exitCode : 1,
      );
    }
  }
  return exitCode;
}

export interface ApplyRuntime extends AdapterInstallRuntime {
  /** Isolated user root injection for tests; CLI production uses os.homedir(). */
  userHome?: string;
}

export const handler = async (argv: Arguments, runtime: ApplyRuntime = {}) => {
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
  const applyOptions = {
    all: Boolean((argv as Arguments<{ all?: boolean }>).all),
    requestedAdapters: mergedRequestedAdapters,
    dryRun: Boolean((argv as Arguments<{ "dry-run"?: boolean }>)["dry-run"]),
    check: Boolean((argv as Arguments<{ check?: boolean }>).check),
    artifactKind: parseCliArtifact(argv),
    scope: (argv as Arguments<{ scope?: ApplyScope }>).scope,
    userHome: runtime.userHome,
  };

  const runApply = async () => {
    logger.info(pc.bold(pc.blue(t("commands.apply.running"))));
    const readOnly = applyOptions.dryRun || applyOptions.check;
    const configReady = await ensureConfigReadyForApply(!readOnly);
    if (!configReady) {
      process.exitCode = 1;
      return;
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
      const config = await loadConfig(); // user config from ai.config.js
      if (runtimeLang) {
        config.language = runtimeLang;
      } else if (!process.env.AI_JUE_LANG && config.language) {
        await initI18n(config.language);
      }
      logger.debug(pc.dim(t("commands.apply.loaded_config")));

<<<<<<< HEAD
      const frozen = Boolean((argv as Arguments<{ frozen?: boolean }>).frozen);
=======
      const registry = loadCapabilityRegistry(config.extensions ?? [], process.cwd());

>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
      const finalConfig = await resolveFinalConfig(config, {
        frozen,
        persistLock: !readOnly && !frozen,
        readOnly,
        registry,
      });

<<<<<<< HEAD
      const exitCode = await runAdapters(
        finalConfig,
        process.cwd(),
        applyOptions,
        runtime,
      );
=======
      const exitCode = await runAdapters(finalConfig, process.cwd(), {
        ...applyOptions,
        registry,
      });
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
      process.exitCode = exitCode;

      if (exitCode === 0) {
        logger.success(pc.bold(pc.green(t("commands.apply.finished"))));
      }
    } catch (error: any) {
      logger.error(t("commands.apply.failed", { message: error.message }));
      process.exitCode = typeof error?.exitCode === "number" ? error.exitCode : 1;
    }
  };

  await runApply();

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
      process.exit(0);
    };

    process.on("SIGINT", cleanup);
    process.on("SIGTERM", cleanup);

    // Keep process alive
    await new Promise(() => {});
  }
};
