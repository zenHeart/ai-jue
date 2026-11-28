import pc from "picocolors";
import { logger } from "../logger";
import { t } from "../i18n";

/**
 * Emits a single deprecation notice on stderr (via `logger.warn` -> `console.warn`)
 * so legacy commands signal their status without polluting stdout / `--json` output.
 */
export function warnDeprecatedCommand(
  commandName: string,
  replacement: string,
): void {
  const message = pc.yellow(
    t("common.deprecated_command", {
      command: commandName,
      replacement,
    }),
  );
  if (typeof logger.warn === "function") {
    logger.warn(message);
  } else {
    console.warn(message);
  }
}
