import { Arguments, CommandBuilder } from "yargs";
import { loadConfig } from "../config";
import path from "path";
import fs from "fs";
import pc from "picocolors";
import { logger } from "../logger";
import { initI18n, t } from "../i18n";
import { warnDeprecatedCommand } from "./deprecated";

export const command = "validate";
export const describe = "";

export const builder: CommandBuilder = (yargs) => yargs;

/** Avoid double-prefixing preset names that already start with `jue-preset-`. */
export function resolvePresetPackageName(presetName: string): string {
  return presetName.startsWith("jue-preset-")
    ? presetName
    : `jue-preset-${presetName}`;
}

export const handler = async (argv: Arguments) => {
  const config = await loadConfig();
  if (!process.env.AI_JUE_LANG && config.language) {
    await initI18n(config.language);
  }
  warnDeprecatedCommand("validate", "jue apply --check");
  logger.info(pc.blue(t("commands.validate.validating")));
  let hasErrors = false;

  // 1. Validate Structure
  if (config.presets && !Array.isArray(config.presets)) {
    logger.error(pc.red('[ERROR] "presets" must be an array.'));
    hasErrors = true;
  }

  // 2. Validate Presets Existence
  const presets = config.presets || (config.preset ? [config.preset] : []);
  for (const presetName of presets) {
    try {
      const packageName = resolvePresetPackageName(presetName);
      require.resolve(`${packageName}/package.json`, {
        paths: [process.cwd()],
      });
      logger.success(pc.green(`[OK] Preset "${presetName}" found.`));
    } catch (e) {
      logger.error(pc.red(`[ERROR] Preset "${presetName}" not installed.`));
      hasErrors = true;
    }
  }

  // 3. Validate Extends
  if (config.extends) {
    for (const [key, value] of Object.entries(config.extends)) {
      const paths = Array.isArray(value) ? value : [value];
      for (const p of paths) {
        const absPath = path.resolve(process.cwd(), p);
        if (fs.existsSync(absPath)) {
          logger.success(pc.green(`[OK] Extended asset "${p}" found.`));
        } else {
          logger.error(pc.red(`[ERROR] Extended asset "${p}" not found.`));
          hasErrors = true;
        }
      }
    }
  }

  if (hasErrors) {
    logger.error(pc.red(t("commands.validate.invalid")));
    process.exit(1);
  } else {
    logger.success(pc.green(t("commands.validate.valid")));
  }
};
