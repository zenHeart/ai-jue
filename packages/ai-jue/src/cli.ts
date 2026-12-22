#!/usr/bin/env node
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import {
  handler as initHandler,
  builder as initBuilder,
  command as initCommandStr,
} from "./commands/init";
import {
  handler as applyHandler,
  builder as applyBuilder,
  command as applyCommandStr,
} from "./commands/apply";
import {
  handler as inspectHandler,
  builder as inspectBuilder,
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

/** Reject ambiguous input before a command can fall back to a different source or destination. */
function validateSelectors(argv: yargs.Arguments): void {
  const single = [
    "config", "artifact", "scope", "destination", "extension", "fixtures",
    "sync-repo", "create-private", "sync-tools", "automatic", "publish",
    "restore", "compare", "accept-remote", "revision", "trust-revision",
  ];
  for (const option of [...single, "adapter", "skill"]) {
    const value = argv[option];
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [value];
    const repeatable = option === "skill" || (option === "adapter" && argv._[0] !== "inspect");
    const blank = option === "adapter" ? /^[,\s]*$/ : /^\s*$/;
    if (!values.length || (!repeatable && values.length !== 1) ||
        values.some(item => typeof item !== "string" || blank.test(item)))
      throw new Error(t("common.invalid_selector", { option }));
  }
}

/**
 * CLI entry point. Deliberately avoids loading project `jue.config.js` up front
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
      if (argv.from !== undefined && (typeof argv.from !== "string" || !argv.from.trim())) {
        throw new Error(t("common.invalid_source"));
      }
      validateSelectors(argv);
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

  // Surface recovery instructions without yargs usage text and internal stack frames.
  if (rawArgv.some(arg => /^--(?:sync|sync-repo|create-private|from)(?:=|$)/.test(arg))) {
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
