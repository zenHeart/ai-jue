// Isolated child entry point. Keeping process cwd and HOME separate prevents config discovery in the caller's project.
import { handler } from "../commands/apply";
import { initI18n } from "../i18n";
import { targetName } from "./skills";
async function main(): Promise<void> {
  await initI18n();
  const adapter = process.argv.slice(2).map(targetName);
  for (const flags of [{ "dry-run": true }, {}, { check: true }]) {
    await handler(
      {
        _: [],
        $0: "jue",
        config: process.cwd(),
        scope: "user",
        artifact: "project",
        frozen: true,
        adapter,
        ...flags,
      },
      { personalSkillsOnly: true },
    );
    if (process.exitCode) return;
  }
}
if (require.main === module)
  main().catch(() => {
    process.exitCode = 1;
  });
