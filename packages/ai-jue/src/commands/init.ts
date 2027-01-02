import { buildDevDependencyInstallArgs, detectPackageManager, packageManagerExecutable, packageManagerSpawnOptions } from "../package-manager";
import { normalizePresetPackageName } from "../preset-name";
import { canResolvePackageManifest } from "../package-resolver";
import { Arguments, CommandBuilder } from "yargs";
import path from "path";
import fs from "fs";
import os from "node:os";
import readline from "readline";
import { spawnSync } from "child_process";
import { logger } from "../logger";
import {
  BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap,
} from "../builtin-adapter-bootstrap";
import { adapterPackageName, resolveAdapterAlias, loadAdapterCatalog } from "../adapter-discovery";
import { detectAgents } from "../discovery";
import { loadAdapterSelection, loadCapabilityRegistry, bindSelectedAdapterConversions } from "../extension-loader";
import { ASSET_DIR, CONFIG_FILE, workspaceRoot } from "../paths";
import { hasSourceAssets } from "../core-apply";
import { CanonicalWriteConflictError, writeCanonicalDocument } from "../canonical-writer";
import { loadConfig } from "../config";
import type { Adapter } from "ai-jue-core";

import { t } from "../i18n";

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans);
    }),
  );
}

export const command = "init";
export const describe = "";

export const builder: CommandBuilder = (yargs) => yargs
  .option("sync-tools", { type: "string", choices: ["git", "github"], conflicts: ["create-private", "sync-repo", "scope", "adapter", "from", "skill"], description: "Prepare missing Git or Git and GitHub CLI with the local package manager" })
  .option("create-private", { type: "string", requiresArg: true, conflicts: "sync-repo", description: "Create and bind a private GitHub OWNER/NAME" })
  .option("sync-repo", { type: "string", requiresArg: true, description: "Bind this device to a personal asset repository" })
  .option("trust-revision", { type: "string", requiresArg: true, implies: "sync-repo", description: "Enroll Adapters from this exact reviewed repository commit" })
  .option("scope", { description: "Read existing skills from the project or user home", choices: ["project", "user"] as const, type: "string" })
  .option("skill", { type: "string", array: true, requiresArg: true, description: "Select an existing skill (repeatable)" })
  .option("destination", { type: "string", choices: ["project", "user"], implies: "skill", conflicts: ["sync-repo", "create-private"], description: "Save selected skills in the project (default) or personal library" })
  .option("from", {
    type: "string",
    description: t("commands.init.from_describe", {
      defaultValue: "Extract existing native assets from this Adapter",
    }),
  })
  .option("adapter", {
    type: "string",
    array: true,
    requiresArg: true,
    description: t("commands.init.adapter_describe", {
      defaultValue: "Target Adapter to configure (repeatable)",
    }),
  })
  .option("dry-run", {
    type: "boolean",
    default: false,
    description: t("commands.init.dry_run_describe", {
      defaultValue: "Preview extracted assets without writing files",
    }),
  })
  .option("yes", {
    type: "boolean",
    default: false,
    description: t("commands.init.yes_describe", {
      defaultValue: "Accept defaults without interactive prompts",
    }),
  });

export interface InitFlowOptions {
  promptForAssetDir?: boolean;
  ensurePresetInstalled?: boolean;
  from?: string;
  adapters?: string[];
  dryRun?: boolean;
  yes?: boolean;
  cwd?: string;
  /** Host-selected distribution; never inferred from untrusted project metadata. */
  composition?: readonly BuiltinAdapterBootstrap[];
}

function isEsmProject(cwd: string = process.cwd()): boolean {
  const pkgPath = path.join(cwd, "package.json");
  if (!fs.existsSync(pkgPath)) return false;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    return pkg.type === "module";
  } catch {
    return false;
  }
}

function isPresetInstalled(presetName: string, cwd: string = process.cwd()): boolean {
  return canResolvePackageManifest(normalizePresetPackageName(presetName), [cwd]);
}

function canResolveAdapter(packageName: string, cwd: string): boolean {
  try {
    require.resolve(packageName, { paths: [cwd, __dirname] });
    return true;
  } catch {
    return false;
  }
}

function installPresetPackage(presetName: string, cwd: string = process.cwd()): boolean {
  const pkgName = normalizePresetPackageName(presetName);
  const pm = detectPackageManager(cwd);
  const args = buildDevDependencyInstallArgs(pm, pkgName);
  logger.info(
    t("commands.init.installing_preset", {
      packageName: pkgName,
      command: `${pm} ${args.join(" ")}`,
    }),
  );

  const result = spawnSync(packageManagerExecutable(pm), args, packageManagerSpawnOptions(cwd));
  return result.status === 0;
}

/**
 * Renders the initial `jue.config.js` template matching the project's module
 * format (`export default` for `"type": "module"` projects, `module.exports`
 * otherwise). Deliberately omits a `@type {import('ai-jue').Config}` JSDoc
 * annotation because `ai-jue` is a CLI-only package with no library type entry.
 */
export interface ConfigTemplateOptions {
  extensions?: string[];
  targets?: Record<string, { artifact?: string }>;
}

export function renderConfigTemplate(
  presetName: string,
  esm: boolean,
  options: ConfigTemplateOptions = {},
): string {
  const normalizedPreset = presetName.trim() || "base";
  const exportPrefix = esm ? "export default" : "module.exports =";
  // Empty sections request synchronization. Leave undeclared assets under local control.
  const extensions = options.extensions !== undefined
    ? `\n  extensions: ${JSON.stringify(options.extensions)},\n`
    : "";
  const targets = options.targets && Object.keys(options.targets).length > 0
    ? `\n  targets: ${JSON.stringify(options.targets, null, 2).replace(/\n/g, "\n  ")},\n`
    : "";
  return `${exportPrefix} {
  // Ordered presets to load
  presets: [${JSON.stringify(normalizedPreset)}],

${extensions}${targets}};
`;
}

interface InitSource {
  packageName: string;
  adapter: Adapter;
}

async function resolveSourceAdapter(
  from: string | undefined,
  cwd: string,
  yes: boolean,
  composition: readonly BuiltinAdapterBootstrap[],
): Promise<InitSource | undefined> {
  const load = (name: string): InitSource => {
    const selection = resolveAdapterAlias(name, cwd, composition);
    return { packageName: adapterPackageName(selection), adapter: loadAdapterSelection(selection, cwd) };
  };
  if (from?.trim()) return load(from.trim());
  // Inventory must not import installed third-party packages or interpret shared files as a client.
  const ids = new Set(detectAgents(cwd, composition));
  const detected = composition.filter(entry =>
    ids.has(entry.inventoryId) && canResolveAdapter(entry.packageName, cwd));
  if (detected.length === 0) return undefined;
  if (detected.length === 1) return load(detected[0].packageName);
  if (yes) {
    throw new Error(t("commands.init.multiple_sources", {
      names: detected.map(entry => entry.inventoryId).join(", "),
    }));
  }
  logger.info(t("commands.init.select_source", {
    names: detected.map((entry, index) => `${index + 1}. ${entry.inventoryId}`).join("\n"),
  }));
  const answer = await askQuestion(t("commands.init.source_selection_prompt"));
  const selected = detected[Number(answer) - 1];
  if (!selected) throw new Error(t("commands.init.invalid_source_selection"));
  return load(selected.packageName);
}

function resolveTemplateOptions(
  source: InitSource | undefined,
  adapters: string[] | undefined,
  cwd: string,
  composition: readonly BuiltinAdapterBootstrap[],
): ConfigTemplateOptions {
  const availablePackages = composition
    .map((entry) => entry.packageName)
    .filter((packageName) => canResolveAdapter(packageName, cwd));
  const explicit = (adapters ?? []).map((adapter) => resolveAdapterAlias(adapter, cwd, composition));
  const targets: NonNullable<ConfigTemplateOptions["targets"]> = {};
  const addTarget = (adapter: Adapter) => {
    const key = adapter.metadata?.configKey ?? adapter.id;
    const artifact = adapter.metadata?.defaultArtifact;
    targets[key] = artifact ? { artifact } : {};
  };
  // A provider can replace a built-in ID. Reconstructing its package from that ID can switch writers.
  if (source && !explicit.length) {
    addTarget(source.adapter);
    const extensions = availablePackages.includes(source.packageName) ? availablePackages : [source.packageName];
    return { extensions, targets };
  }
  // A distribution may make an Adapter available without recommending it for a new project.
  // Explicit selection and source capture remain independent of this recommendation.
  const recommended = composition.filter(entry => entry.defaultTarget !== false)
    .map(entry => entry.packageName).filter(packageName => availablePackages.includes(packageName));
  const selections = [...new Set(explicit.length ? explicit : recommended)];
  const extensions = [...new Set((explicit.length ? explicit : availablePackages).map(adapterPackageName))];
  for (const selection of selections) {
    try {
      addTarget(loadAdapterSelection(selection, cwd));
    } catch {
      targets[selection] = {};
    }
  }
  return { extensions, targets };
}

export async function runInitFlow(options: InitFlowOptions = {}): Promise<void> {
  const promptForAssetDir = options.promptForAssetDir ?? true;
  const ensurePresetInstalled = options.ensurePresetInstalled ?? true;
  const cwd = options.cwd ?? workspaceRoot();
  const yes = Boolean(options.yes || options.dryRun);
  const dryRun = Boolean(options.dryRun);
  const composition = options.composition ?? BUILTIN_ADAPTER_BOOTSTRAP;

  logger.info(t("commands.init.running"));
  const esm = isEsmProject(cwd);
  const configFileName = CONFIG_FILE;
  const configPath = path.join(cwd, configFileName);
  let selectedPreset = "base";

  // Resolve the source before creating config or offering installs, including auto-detection.
  const declared = options.from?.trim() && fs.existsSync(configPath)
    ? (await loadConfig(cwd)).extensions
    : undefined;
  let source: InitSource | undefined;
  let selection: string | undefined;
  if (declared && options.from?.trim()) {
    const catalog = loadAdapterCatalog(declared.map(adapterPackageName), cwd, {
      onConflict: message => logger.warn(message),
    });
    selection = catalog.resolve(options.from.trim());
    const adapter = selection && catalog.resolveAdapter(selection);
    if (selection && adapter) source = { packageName: adapterPackageName(selection), adapter };
  }
  // Capture can explicitly select a source outside the configured destination
  // list. Preserve that legacy read, without binding untrusted contributions.
  if (!source) source = await resolveSourceAdapter(options.from, cwd, yes, composition);
  const registry = declared && selection ? loadCapabilityRegistry(declared, cwd) : undefined;
  const readContext = { artifactRoot: cwd, scope: "project" } as const;
  const context = { ...readContext, artifactKind: source?.adapter.metadata?.defaultArtifact ?? "project" };
  const reader = source && registry && selection
    ? bindSelectedAdapterConversions(source.adapter, selection, cwd, context, registry)
    : source?.adapter;
  const canonical = await reader?.read(reader === source?.adapter ? readContext : context);
  const hasAssets = canonical && hasSourceAssets(canonical);
  const readsProjectInstructions = source?.adapter.metadata?.readsProjectInstructions;
  if (options.from?.trim() && !hasAssets) {
    throw new Error(t("common.empty_source", { source: options.from }));
  }
  if (canonical && hasAssets && !dryRun) {
    // The writer checks again after any interactive prompts.
    const { conflicts } = writeCanonicalDocument(canonical, cwd, { dryRun: true, readsProjectInstructions, registry });
    if (conflicts.length) throw new CanonicalWriteConflictError(conflicts);
  }

  const existingConfig = fs.existsSync(configPath);

  let createConfig = true;
  if (existingConfig) {
    logger.warn(t("commands.init.already_exists"));
    createConfig = false;
  } else if (!yes) {
    const answer = await askQuestion(t("commands.init.ask_create_config"));
    createConfig = answer.toLowerCase() !== "n";
  }

  if (createConfig) {
    if (!yes) {
      const preset = await askQuestion(t("commands.init.ask_preset"));
      selectedPreset = (preset || "base").trim() || "base";
    }
    const template = resolveTemplateOptions(source, options.adapters, cwd, composition);
    const content = renderConfigTemplate(selectedPreset, esm, template);
    if (dryRun) {
      logger.info(t("commands.init.config_preview"));
    } else {
      fs.writeFileSync(configPath, content, { flag: "wx" });
      logger.success(t("commands.init.created_config"));
    }
  }

  if (ensurePresetInstalled && !dryRun) {
    if (!isPresetInstalled(selectedPreset, cwd)) {
      if (yes) {
        logger.warn(t("commands.init.skip_install_auto", {
          packageName: normalizePresetPackageName(selectedPreset),
        }));
      } else {
        const answer = await askQuestion(
          t("commands.init.ask_install_preset", {
            packageName: normalizePresetPackageName(selectedPreset),
          }),
        );
        if (answer.trim().toLowerCase() !== "n") {
          const ok = installPresetPackage(selectedPreset, cwd);
          if (ok) {
            logger.success(t("commands.init.installed_preset", {
              packageName: normalizePresetPackageName(selectedPreset),
            }));
          } else {
            logger.warn(t("commands.init.install_preset_failed", {
              packageName: normalizePresetPackageName(selectedPreset),
            }));
          }
        } else {
          logger.warn(t("commands.init.skip_install_preset", {
            packageName: normalizePresetPackageName(selectedPreset),
          }));
        }
      }
    } else {
      logger.info(t("commands.init.preset_already_installed", {
        packageName: normalizePresetPackageName(selectedPreset),
      }));
    }
  }

  if (source && canonical) {
    if (!hasAssets) {
      logger.warn(t("common.empty_source", { source: source.adapter.id }));
      return;
    }
    const result = writeCanonicalDocument(canonical, cwd, { dryRun, readsProjectInstructions, registry });
    if (dryRun) {
      logger.info(t("commands.init.extract_preview", { count: result.files.length }));
      for (const file of result.files) logger.info(JSON.stringify(file.path));
    } else if (!result.written.length) {
      logger.info(t("commands.init.unchanged", { count: result.unchanged.length }));
    } else {
      logger.success(t("commands.init.extracted", { count: result.written.length }));
    }
    if (result.conflicts.length > 0) {
      logger.warn(t("commands.init.extract_conflicts", { paths: result.conflicts.join(", ") }));
    }
  }

  if (!source && promptForAssetDir && !dryRun) {
    const assetDir = path.join(cwd, ASSET_DIR);
    if (!fs.existsSync(assetDir)) {
      const answer = yes ? "n" : await askQuestion(t("commands.init.ask_create_dir"));
      if (answer.trim().toLowerCase() === "y") {
        fs.mkdirSync(assetDir);
        logger.success(t("commands.init.created_dir"));
      } else {
        logger.info(t("commands.init.skip_create_dir"));
      }
    } else {
      logger.info(t("commands.init.dir_exists"));
    }
  } else if (!source) {
    logger.info(t("commands.init.skip_create_dir_auto"));
  }
}

export const handler = async (argv: Arguments, runtime: { composition?: readonly BuiltinAdapterBootstrap[] } = {}) => {
  if (argv["sync-tools"]) {
    const { prepareSyncTools } = await import("../personal-sync/tools");
    return prepareSyncTools(argv["sync-tools"] === "github", Boolean(argv["dry-run"]));
  }
  if (argv["sync-repo"] || argv["create-private"]) {
    if ((argv.from && !argv["create-private"]) || argv["dry-run"]) throw new Error("Binding requires an explicit repository and targets.");
    const { bind } = await import("../personal-sync");
    return bind(argv, runtime.composition);
  }
  if (argv.scope === "user" || argv.skill) {
    const { capture, selectedPersonalSyncSource, skillNames } = await import("../personal-sync/skills");
    const names = Array.isArray(argv.skill) ? argv.skill.map(String) : [];
    if (!names.length) {
      if (!argv["dry-run"]) throw new Error("Preview with --dry-run and select --skill NAME.");
      const { directory } = selectedPersonalSyncSource(
        String(argv.from ?? ""), process.cwd(), "user", runtime.composition,
      );
      process.stdout.write(JSON.stringify(skillNames(os.homedir(), directory)) + "\n");
      return;
    }
    const target = String(argv.from ?? "");
    const scope = argv.scope === "user" ? "user" : "project";
    const source = scope === "user" ? os.homedir() : workspaceRoot();
    const destination = argv.destination === "user" ? os.homedir() : workspaceRoot();
    const result = await capture(source, target, names, destination, Boolean(argv["dry-run"]), process.cwd(), scope, runtime.composition);
    process.stdout.write(JSON.stringify({ destination: argv.destination ?? "project", files: result.files.map(file => file.path), conflicts: result.conflicts }) + "\n");
    return;
  }
  await runInitFlow({
    from: typeof argv.from === "string" ? argv.from : undefined,
    adapters: Array.isArray(argv.adapter) ? argv.adapter.map(String) : [],
    dryRun: Boolean(argv["dry-run"]),
    yes: Boolean(argv.yes),
    composition: runtime.composition,
  });
};
