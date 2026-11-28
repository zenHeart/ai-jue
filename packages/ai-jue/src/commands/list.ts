import { Arguments, CommandBuilder } from "yargs";
import { loadConfig } from "../config";
import { resolveFinalConfig } from "../resolver";
import { logger } from "../logger";
import { initI18n, t } from "../i18n";
import { warnDeprecatedCommand } from "./deprecated";

export const command = "list [type]";
export const describe = "";

export const builder: CommandBuilder = (yargs) => {
  return yargs.positional("type", {
    describe: t("commands.list.type_describe", {
      defaultValue: "Type of assets to list",
    }),
    type: "string",
    choices: ["presets", "prompts", "skills", "all"],
    default: "all",
  });
};

export const handler = async (argv: Arguments) => {
  const type = argv.type as string;
  const config = await loadConfig();
  if (!process.env.AI_JUE_LANG && config.language) {
    await initI18n(config.language);
  }
  warnDeprecatedCommand("list", "jue inspect");
  const finalConfig = await resolveFinalConfig(config, {
    persistLock: false,
    readOnly: true,
  });

  if (type === "presets" || type === "all") {
    const presets = config.presets || (config.preset ? [config.preset] : []);
    logger.info(t("commands.list.active_presets"));
    if (presets.length > 0) {
      presets.forEach((p: string) => logger.log(`- ${p}`));
    } else {
      logger.log(`  ${t("commands.list.none", { defaultValue: "(none)" })}`);
    }
  }

  if (type === "prompts" || type === "all") {
    logger.info(
      t("commands.list.prompts_header", { defaultValue: "\nLoaded Prompts:" }),
    );
    if (finalConfig.prompts && Object.keys(finalConfig.prompts).length > 0) {
      Object.keys(finalConfig.prompts).forEach((key) => logger.log(`- ${key}`));
    } else {
      logger.log(`  ${t("commands.list.none", { defaultValue: "(none)" })}`);
    }
  }

  if (type === "skills" || type === "all") {
    logger.info(
      t("commands.list.skills_header", { defaultValue: "\nLoaded Skills:" }),
    );
    if (finalConfig.skills && Object.keys(finalConfig.skills).length > 0) {
      Object.keys(finalConfig.skills).forEach((key) => logger.log(`- ${key}`));
    } else {
      logger.log(`  ${t("commands.list.none", { defaultValue: "(none)" })}`);
    }
  }
};
