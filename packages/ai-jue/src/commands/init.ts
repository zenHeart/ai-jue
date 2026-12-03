import { Arguments, CommandBuilder } from "yargs";
import path from "path";
import fs from "fs";
import readline from "readline";
import { spawnSync } from "child_process";
import { logger } from "../logger";
import {
  BUILTIN_ADAPTER_BOOTSTRAP,
} from "../builtin-adapter-bootstrap";
import {
  findAdapterPackageNames,
  loadAdapterCatalog,
  resolveAdapterAlias,
} from "../adapter-discovery";
import { loadAdapterSelection } from "../extension-loader";
import { writeCanonicalDocument } from "../canonical-writer";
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
  .option("from", {
    type: "string",
    description: t("commands.init.from_describe", {
      defaultValue: "Extract existing native assets from this Adapter",
    }),
  })
  .option("adapter", {
    type: "string",
    array: true,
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
  promptForAiDir?: boolean;
  ensurePresetInstalled?: boolean;
  from?: string;
  adapters?: string[];
  dryRun?: boolean;
  yes?: boolean;
  cwd?: string;
}

function resolvePresetPackageName(presetName: string): string {
  return presetName.startsWith("jue-preset-")
    ? presetName
    : `jue-preset-${presetName}`;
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
  const pkgName = resolvePresetPackageName(presetName);
  try {
    require.resolve(`${pkgName}/package.json`, { paths: [cwd] });
    return true;
  } catch {
    return false;
  }
}

function detectPackageManager(cwd: string = process.cwd()): "npm" | "pnpm" | "yarn" {
  if (fs.existsSync(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(cwd, "yarn.lock"))) return "yarn";
  return "npm";
}

function canResolveBuiltinAdapter(packageName: string, cwd: string): boolean {
  try {
    require.resolve(packageName, { paths: [cwd, __dirname] });
    return true;
  } catch {
    return false;
  }
}

function installPresetPackage(presetName: string, cwd: string = process.cwd()): boolean {
  const pkgName = resolvePresetPackageName(presetName);
  const pm = detectPackageManager(cwd);
  const argsByPm: Record<string, string[]> = {
    npm: ["install", "-D", pkgName],
    pnpm: ["add", "-D", pkgName],
    yarn: ["add", "-D", pkgName],
  };

  const args = argsByPm[pm];
  logger.info(
    t("commands.init.installing_preset", {
      packageName: pkgName,
      command: `${pm} ${args.join(" ")}`,
    }),
  );

  const result = spawnSync(pm, args, {
    cwd,
    stdio: "inherit",
    env: process.env,
  });
  return result.status === 0;
}

/**
 * Renders the initial `ai.config.js` template matching the project's module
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
  const extensions = options.extensions?.length
    ? `\n  extensions: ${JSON.stringify(options.extensions)},\n`
    : "";
  const targets = options.targets && Object.keys(options.targets).length > 0
    ? `\n  targets: ${JSON.stringify(options.targets, null, 2).replace(/\n/g, "\n  ")},\n`
    : "";
  return `${exportPrefix} {
  // Ordered presets to load
  presets: [${JSON.stringify(normalizedPreset)}],

  // Language for generated artifacts ("en" | "zh", default: "en")
  language: "en",
${extensions}${targets}
  mcp: { servers: {} },
  agents: {},
};
`;
}

async function detectSourceAdapters(cwd: string): Promise<Adapter[]> {
  let discovered: string[] = [];
  try {
    discovered = await findAdapterPackageNames(cwd);
  } catch {
    // Discovery is best-effort during init; explicit --from remains authoritative.
    discovered = [];
  }
  const builtins = BUILTIN_ADAPTER_BOOTSTRAP
    .map((entry) => entry.packageName)
    .filter((packageName) => canResolveBuiltinAdapter(packageName, cwd));
  const catalog = loadAdapterCatalog(
    [...new Set([...discovered, ...builtins])],
    cwd,
    { onError: () => undefined },
  );
  return catalog.entries.flatMap((entry) =>
    entry.adapters.filter((adapter) =>
      adapter.metadata?.discovery?.some((relativePath) =>
        fs.existsSync(path.join(cwd, relativePath)),
      ),
    ),
  );
}

async function resolveSourceAdapter(
  from: string | undefined,
  cwd: string,
  yes: boolean,
): Promise<Adapter | undefined> {
  if (from?.trim()) {
    return loadAdapterSelection(resolveAdapterAlias(from.trim(), cwd), cwd);
  }
  const detected = await detectSourceAdapters(cwd);
  if (detected.length === 0) return undefined;
  if (detected.length === 1) return detected[0];
  if (yes) {
    throw new Error(t("commands.init.multiple_sources", {
      names: detected.map((adapter) => adapter.id).join(", "),
    }));
  }
  logger.info(t("commands.init.select_source", {
    names: detected.map((adapter, index) => `${index + 1}. ${adapter.id}`).join("\n"),
  }));
  const answer = await askQuestion(t("commands.init.source_selection_prompt"));
  const selected = detected[Number(answer) - 1];
  if (!selected) throw new Error(t("commands.init.invalid_source_selection"));
  return selected;
}

async function resolveTemplateOptions(
  source: Adapter | undefined,
  adapters: string[] | undefined,
  cwd: string,
): Promise<ConfigTemplateOptions> {
  const builtins = BUILTIN_ADAPTER_BOOTSTRAP
    .map((entry) => entry.packageName)
    .filter((packageName) => canResolveBuiltinAdapter(packageName, cwd));
  const explicit = (adapters ?? []).map((adapter) => resolveAdapterAlias(adapter, cwd));
  const extensions = [...new Set([...builtins, ...explicit])];
  const targetSelections = explicit.length > 0
    ? explicit
    : source
      ? [resolveAdapterAlias(source.id, cwd)]
      : builtins;
  const targets: Record<string, { artifact?: string }> = {};
  for (const selection of targetSelections) {
    try {
      const adapter = loadAdapterSelection(selection, cwd);
      const key = adapter.metadata?.configKey ?? adapter.id;
      targets[key] = adapter.metadata?.defaultArtifact
        ? { artifact: adapter.metadata.defaultArtifact }
        : {};
    } catch {
      targets[selection] = {};
    }
  }
  return { extensions, targets };
}

export async function runInitFlow(options: InitFlowOptions = {}): Promise<void> {
  const promptForAiDir = options.promptForAiDir ?? true;
  const ensurePresetInstalled = options.ensurePresetInstalled ?? true;
  const cwd = options.cwd ?? process.cwd();
  const yes = Boolean(options.yes);
  const dryRun = Boolean(options.dryRun);

  logger.info(t("commands.init.running"));
  const esm = isEsmProject(cwd);
  const configFileName = "ai.config.js";
  const configPath = path.join(cwd, configFileName);
  let selectedPreset = "base";

  // Explicit extraction and non-interactive runs resolve the source before any
  // writes. Interactive init keeps its historical first prompt, then discovers
  // an unambiguous source after the user has chosen the project defaults.
  const source = options.from?.trim() || yes
    ? await resolveSourceAdapter(options.from, cwd, yes)
    : undefined;

  const existingConfigPaths = [
    "ai.config.js", "ai.config.cjs", "ai.config.json",
    "jue.config.js", "jue.config.cjs", "jue.config.json",
    ".airc.js", ".airc.json", ".juerc.js", ".juerc.json",
  ];
  const existingConfig = existingConfigPaths.find((entry) =>
    fs.existsSync(path.join(cwd, entry)),
  );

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
    const template = await resolveTemplateOptions(source, options.adapters, cwd);
    const content = renderConfigTemplate(selectedPreset, esm, template);
    if (dryRun) {
      logger.info(t("commands.init.config_preview"));
    } else {
      fs.writeFileSync(configPath, content);
      logger.success(t("commands.init.created_config"));
    }
  }

  if (ensurePresetInstalled) {
    if (!isPresetInstalled(selectedPreset, cwd)) {
      if (yes) {
        logger.warn(t("commands.init.skip_install_auto", {
          packageName: resolvePresetPackageName(selectedPreset),
        }));
      } else {
        const answer = await askQuestion(
          t("commands.init.ask_install_preset", {
            packageName: resolvePresetPackageName(selectedPreset),
          }),
        );
        if (answer.trim().toLowerCase() !== "n") {
          const ok = installPresetPackage(selectedPreset, cwd);
          if (ok) {
            logger.success(t("commands.init.installed_preset", {
              packageName: resolvePresetPackageName(selectedPreset),
            }));
          } else {
            logger.warn(t("commands.init.install_preset_failed", {
              packageName: resolvePresetPackageName(selectedPreset),
            }));
          }
        } else {
          logger.warn(t("commands.init.skip_install_preset", {
            packageName: resolvePresetPackageName(selectedPreset),
          }));
        }
      }
    } else {
      logger.info(t("commands.init.preset_already_installed", {
        packageName: resolvePresetPackageName(selectedPreset),
      }));
    }
  }

  const resolvedSource = source ?? await resolveSourceAdapter(undefined, cwd, yes);
  if (resolvedSource) {
    const tools: Record<string, Record<string, unknown>> = {};
    const canonical = await resolvedSource.read({ artifactRoot: cwd, scope: "project", tools });
    const result = writeCanonicalDocument(canonical, path.join(cwd, ".ai"), { dryRun, tools });
    if (dryRun) {
      logger.info(t("commands.init.extract_preview", { count: result.files.length }));
    } else {
      logger.success(t("commands.init.extracted", { count: result.written.length }));
    }
    if (result.conflicts.length > 0) {
      logger.warn(t("commands.init.extract_conflicts", { paths: result.conflicts.join(", ") }));
    }
  }

  if (!resolvedSource && promptForAiDir) {
    const aiDir = path.join(cwd, ".ai");
    if (!fs.existsSync(aiDir)) {
      const answer = yes ? "n" : await askQuestion(t("commands.init.ask_create_dir"));
      if (answer.trim().toLowerCase() === "y") {
        fs.mkdirSync(aiDir);
        fs.writeFileSync(path.join(aiDir, "AGENTS.md"), "# Project AI context\n");
        fs.mkdirSync(path.join(aiDir, "rules"));
        fs.mkdirSync(path.join(aiDir, "commands"));
        fs.mkdirSync(path.join(aiDir, "skills"));
        fs.mkdirSync(path.join(aiDir, "agents"));
        fs.mkdirSync(path.join(aiDir, "hooks"));
        fs.mkdirSync(path.join(aiDir, "tools"));
        logger.success(t("commands.init.created_dir"));
      } else {
        logger.info(t("commands.init.skip_create_dir"));
      }
    } else {
      logger.info(t("commands.init.dir_exists"));
    }
  } else if (!resolvedSource) {
    logger.info(t("commands.init.skip_create_dir_auto"));
  }
}

export const handler = async (argv: Arguments) => {
  await runInitFlow({
    from: typeof argv.from === "string" ? argv.from : undefined,
    adapters: Array.isArray(argv.adapter) ? argv.adapter.map(String) : [],
    dryRun: Boolean(argv["dry-run"]),
    yes: Boolean(argv.yes),
  });
};
