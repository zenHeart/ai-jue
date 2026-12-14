#!/usr/bin/env node
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import {
  handler as initHandler,
  builder as initBuilder,
  describe as initDescribe,
  command as initCommandStr,
} from "./commands/init";
import {
  handler as applyHandler,
  builder as applyBuilder,
  describe as applyDescribe,
  command as applyCommandStr,
} from "./commands/apply";
import {
  handler as createPresetHandler,
  builder as createPresetBuilder,
  describe as createPresetDescribe,
  command as createPresetCommandStr,
} from "./commands/create-preset";
import {
  handler as checkHandler,
  builder as checkBuilder,
  describe as checkDescribe,
  command as checkCommandStr,
} from "./commands/check";
import {
  handler as validateHandler,
  builder as validateBuilder,
  describe as validateDescribe,
  command as validateCommandStr,
} from "./commands/validate";
import {
  handler as listHandler,
  builder as listBuilder,
  describe as listDescribe,
  command as listCommandStr,
} from "./commands/list";
import {
  handler as formatHandler,
  builder as formatBuilder,
  describe as formatDescribe,
  command as formatCommandStr,
} from "./commands/format";
import {
  handler as capabilityHandler,
  builder as capabilityBuilder,
  describe as capabilityDescribe,
  command as capabilityCommandStr,
} from "./commands/capability";
import {
  handler as extensionHandler,
  builder as extensionBuilder,
  describe as extensionDescribe,
  command as extensionCommandStr,
} from "./commands/extension";
import {
  handler as inspectHandler,
  builder as inspectBuilder,
  describe as inspectDescribe,
  command as inspectCommandStr,
} from "./commands/inspect";
import { logger, LogLevel } from "./logger";
import { initI18n, t } from "./i18n";
const CLI_VERSION: string = require("../package.json").version;

export interface RunCliOptions {
  /** Disable process.exit() on --help/--version/errors when exercised in tests. */
  exitProcess?: boolean;
}

function parseRuntimeLang(rawArgv: string[]): string | undefined {
  for (let i = 0; i < rawArgv.length; i++) {
    const arg = rawArgv[i];
    if (arg === "--lang" || arg === "-l") {
      const value = rawArgv[i + 1];
      if (value && !value.startsWith("-")) return value;
    }
    if (arg.startsWith("--lang=")) {
      const value = arg.slice("--lang=".length).trim();
      if (value) return value;
    }
  }
  return undefined;
}

/**
 * CLI entry point. Deliberately avoids loading project `ai.config.js` up front
 * so `--help`, `--version`, and config-free commands never execute untrusted
 * repository config files; subcommands load config lazily only when executed.
 */
export async function runCli(
  rawArgv: string[] = hideBin(process.argv),
  options: RunCliOptions = {},
): Promise<unknown> {
  const runtimeLang = parseRuntimeLang(rawArgv);
  if (runtimeLang) {
    process.env.AI_JUE_LANG = runtimeLang;
  }
  await initI18n(runtimeLang);

  const parser = yargs(rawArgv)
    .version(CLI_VERSION)
    .option("lang", {
      alias: "l",
      type: "string",
      description: t("common.lang_describe", {
        defaultValue: "Runtime language override (e.g. en, zh)",
      }),
    })
    .option("verbose", {
      alias: "v",
      type: "boolean",
      description: t("common.verbose_describe", {
        defaultValue: "Run with verbose logging",
      }),
    })
    .middleware((argv) => {
      if (argv.verbose) {
        logger.setLevel(LogLevel.DEBUG);
        logger.debug("Verbose mode enabled");
      }
    })
    .command(
      initCommandStr,
      t("commands.init.describe"),
      initBuilder as any,
      initHandler,
    )
    .command(
      applyCommandStr,
      t("commands.apply.describe"),
      applyBuilder as any,
      applyHandler,
    )
    .command(
      createPresetCommandStr,
      t("commands.create-preset.describe"),
      createPresetBuilder as any,
      createPresetHandler,
    )
    .command(
      checkCommandStr,
      t("commands.check.describe"),
      checkBuilder as any,
      checkHandler,
    )
    .command(
      validateCommandStr,
      t("commands.validate.describe"),
      validateBuilder as any,
      validateHandler,
    )
    .command(
      listCommandStr,
      t("commands.list.describe"),
      listBuilder as any,
      listHandler,
    )
    .command(
      formatCommandStr,
      t("commands.format.describe", { defaultValue: "Migrate AI tool configs to .ai directory" }),
      formatBuilder as any,
      formatHandler,
    )
    .command(
      capabilityCommandStr,
      t("commands.capability.describe", {
        defaultValue: "Manage ai.capabilities Capability Source references",
      }),
      capabilityBuilder as any,
      capabilityHandler,
    )
    .command(
      extensionCommandStr,
      t("commands.extension.describe", {
        defaultValue: "Author commands for Extension packages",
      }),
      extensionBuilder as any,
      extensionHandler,
    )
    .command(
      inspectCommandStr,
      t("commands.inspect.describe", {
        defaultValue: "Read-only inspection of Presets, Capabilities, Adapters, and Artifacts",
      }),
      inspectBuilder as any,
      inspectHandler,
    )
    .demandCommand(
      1,
      t("common.demand_command", {
        defaultValue: "You need at least one command before moving on",
      }),
    )
    .strict()
    .help();

  // Sync errors carry recovery instructions consumed by the editor as well as CLI users.
  if (rawArgv.some(arg => /^--(?:sync|sync-repo|create-private)(?:=|$)/.test(arg))) {
    parser.fail((message, error) => { throw error ?? new Error(message); });
  }

  if (options.exitProcess === false) {
    parser.exitProcess(false);
  }

  return await parser.parseAsync();
}

if (require.main === module) {
  runCli().catch((err) => {
    logger.error(err.message);
    process.exit(1);
  });
}
