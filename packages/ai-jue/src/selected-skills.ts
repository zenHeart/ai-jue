import fs from "node:fs";
import { logger } from "./logger";
import { t } from "./i18n";
import { flatSkillItems } from "ai-jue-core";
import type { Adapter, ArtifactChange, CanonicalDocument, WriteContext } from "ai-jue-core";
import { isProjectMarkdown } from "./paths";
import { ownership, type OwnershipOptions } from "./ownership";
import { isSkillName, safe, skillName } from "./personal-sync/skills";

/** Verify the complete bundle, including extra files which an Adapter need not emit.
 * Changes and their authenticated receipts go into the same Core transaction. */
export function planAssetReceipts(
  adapter: Adapter, doc: CanonicalDocument, context: WriteContext,
  changes: ArtifactChange[], options: OwnershipOptions, preview: boolean, selected: boolean,
) {
  const layout = adapter.metadata?.skillRoots;
  const root = layout?.categorized ? undefined : layout?.[context.scope];
  const project = ["project", "workspace"].includes(context.artifactKind ?? "project");
  if (selected && (!root || !project)) throw new Error("Expected a flat skill directory for " + adapter.id);
  if (!project) return;
  const markdown = context.scope === "project" ? changes.filter(item => isProjectMarkdown(item.path)) : [];
  if (!root && !markdown.length) return;
  const skills = root ? flatSkillItems(doc.skills ?? {}) : {};
  const groups = new Map<string, ArtifactChange[]>();
  for (const name of Object.keys(skills)) groups.set(skillName(name), []);
  for (const change of changes) {
    if (!root || !change.path.startsWith(root + "/")) {
      if (selected) throw new Error("Unexpected selected skill output: " + change.path);
      continue;
    }
    const id = skillName(change.path.slice(root.length + 1).split("/")[0]);
    if (change.scope !== context.scope || change.ownership !== "full" || (selected && !groups.has(id)))
      throw new Error("Unexpected skill output: " + change.path);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(change);
  }
  const store = ownership(context.artifactRoot, context.scope, options);
  if (root && !selected && fs.existsSync(safe(store.runtime, "receipts"))) {
    const directory = safe(context.artifactRoot, root);
    const hasCommands = Boolean(Object.keys(doc.commands ?? {}).length);
    for (const entry of fs.existsSync(directory) ? fs.readdirSync(directory, { withFileTypes: true }) : []) {
      if (!entry.isDirectory() || !isSkillName(entry.name) || groups.has(entry.name)) continue;
      const dir = root + "/" + entry.name;
      const retained = store.retained(dir, hasCommands);
      if (retained) logger.warn(t("commands.apply.retained", {
        adapter: retained.consumers?.join(", ") || adapter.id, scope: context.scope, dir, status: t("commands.apply." + retained.status),
      }));
    }
  }
  const receipts: ArtifactChange[] = [];
  const generated: string[] = [];
  // A projected rule or subagent must not become a higher-priority authoring source on the next run.
  for (const change of markdown) {
    if (change.scope !== "project" || change.ownership !== "full" || change.kind === "delete")
      throw new Error("Review project file ownership before removing or replacing " + change.path);
    // Native formatting of this exact input keeps it author-owned and visible to Git.
    if (change.kind === "update" && change.beforeHash && options.source === context.artifactRoot &&
        options.authored?.get(change.path) === change.beforeHash) continue;
    const receipt = store.plan(change.path, [change], preview);
    if (receipt) {
      receipts.push(receipt);
      generated.push(change.path);
    }
  }
  for (const [name, items] of groups) {
    const dir = root + "/" + name;
    const expected = new Set(["SKILL.md"]);
    const skill = skills[name];
    if (skill) {
      for (const key of ["references", "scripts", "assets", "files"] as const) {
        for (const file of Object.keys(skill[key] ?? {})) {
          const relative = key === "files" ? file : key + "/" + file;
          safe(context.artifactRoot, dir + "/" + relative);
          if (expected.has(relative)) throw new Error("Duplicate skill file: " + relative);
          expected.add(relative);
        }
      }
    }
    const receipt = store.plan(dir, items, preview, skill ? expected : undefined);
    if (receipt) {
      receipts.push(receipt);
      if (context.scope === "project") generated.push(...items.map(change => change.path));
    }
  }
  if (!receipts.length && !store.backups.length) return;
  return {
    generated, root: store.runtime, changes: receipts, options: { expectedScope: context.scope },
    backups: store.backups, removals: store.removals,
  };
}
