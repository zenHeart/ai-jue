// Isolated child entry point. Keeping process cwd and HOME separate prevents config discovery in the caller's project.
import { handler } from "../commands/apply";
import { initI18n } from "../i18n";
import { loadFrozenPersonalSyncCatalog, frozenRenderReport, formatFrozenRenderReport, resolvePersonalSyncTarget } from "./skills";
/** Transport selectors without resolving them outside the frozen apply catalog. */
export function renderTargetSelectors(targets: string): string[] {
  const selectors = targets.split(",");
  if (selectors.some(selector => !selector.trim())) throw new Error("Select at least one non-empty Adapter.");
  return selectors;
}
async function main(): Promise<void> {
  await initI18n();
  const [targets, ...skills] = process.argv.slice(2);
  if (targets === "--enroll") {
    if (!skills.length) throw new Error("Select at least one Adapter.");
    const catalog = await loadFrozenPersonalSyncCatalog(process.cwd());
    process.stdout.write("JUE_ENROLLMENT=" + JSON.stringify(skills.map(target => resolvePersonalSyncTarget(catalog, target).selection)) + "\n");
    return;
  }
  const adapter = renderTargetSelectors(targets);
  const catalog = await loadFrozenPersonalSyncCatalog(process.cwd());
  const report = frozenRenderReport(catalog, adapter);
  for (const flags of [{}, { check: true }]) {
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
      { personalSkillsOnly: true, renderNames: skills },
    );
    if (process.exitCode) return;
  }
  process.stdout.write(formatFrozenRenderReport(report) + "\n");
}
if (require.main === module)
  main().catch(() => {
    process.exitCode = 1;
  });
