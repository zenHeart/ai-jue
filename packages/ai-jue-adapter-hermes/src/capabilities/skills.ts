import fs from "fs";
import path from "path";
import { directoryPerItem } from "ai-jue-core";
import type { ArtifactChange, CapabilityMapping } from "ai-jue-core";

const SAFE_SEGMENT = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const DEFAULT_CATEGORY = "general";
const MAIN_FILE = "SKILL.md";
/** Skill-relative support files stay beside SKILL.md so portable Presets keep their complete contract. */
const BUNDLE_KEYS = ["references", "scripts", "assets"] as const;

function assertSafeSegment(kind: string, value: string): void {
  if (!SAFE_SEGMENT.test(value)) {
    throw new Error(`Hermes skill ${kind} must be a safe single path segment: ${value}`);
  }
}

function sortedDirEntries(dirPath: string): fs.Dirent[] {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Flat `skills/<name>/SKILL.md` layout used by Hermes skill-plugin Artifacts. */
export function skillPluginSkills(): CapabilityMapping<Record<string, any>> {
  return directoryPerItem({
    dirPath: (root) => path.join(root, "skills"),
    mainFileName: MAIN_FILE,
    bundleKeys: [...BUNDLE_KEYS, "files"],
  });
}

/**
 * `skills/<category>/<name>/SKILL.md` (+ optional support directories), verified
 * against a live Hermes installation's `~/.hermes/skills/` tree — e.g.
 * `skills/software-development/plan/SKILL.md`,
 * `skills/software-development/hermes-windows-maintenance/references/*.md`.
 *
 * Each category uses the shared directory-per-item mapping to retain nested and
 * binary attachments. The default category has flat Canonical keys; other
 * categories use "<category>/<name>" so their native grouping survives a round trip.
 */
export function skills(): CapabilityMapping<Record<string, any>> {
  return {
    read(root) {
      const skillsDir = path.join(root, "skills");
      const result: Record<string, any> = {};
      for (const categoryEntry of sortedDirEntries(skillsDir)) {
        if (!categoryEntry.isDirectory() || categoryEntry.name.startsWith(".")) continue;
        const category = categoryEntry.name;
        const items = categorySkills(category).read(root);
        for (const [name, skill] of Object.entries(items ?? {})) {
          result[category === DEFAULT_CATEGORY ? name : `${category}/${name}`] = skill;
        }
      }
      return Object.keys(result).length > 0 ? result : undefined;
    },
    write(root, value, target, scope) {
      const categories = new Map<string, Record<string, unknown>>();
      for (const [key, skill] of Object.entries(value)) {
        const slash = key.indexOf("/");
        const category = slash < 0 ? DEFAULT_CATEGORY : key.slice(0, slash);
        const name = slash < 0 ? key : key.slice(slash + 1);
        assertSafeSegment("category", category);
        assertSafeSegment("name", name);
        const items = categories.get(category) ?? Object.create(null);
        if (Object.prototype.hasOwnProperty.call(items, name)) {
          throw new Error(`Hermes skills "${name}" and "${key}" both map to "skills/${category}/${name}"`);
        }
        items[name] = skill;
        categories.set(category, items);
      }
      const changes: ArtifactChange[] = [];
      for (const [category, items] of categories) {
        // Hermes workspaces can also contain skills installed outside ai-jue.
        changes.push(...categorySkills(category).write(root, items, target, scope).filter(change => change.kind !== "delete"));
      }
      return changes;
    },
  };
}

function categorySkills(category: string) {
  return directoryPerItem({
    dirPath: (root) => path.join(root, "skills", category),
    mainFileName: MAIN_FILE,
    bundleKeys: [...BUNDLE_KEYS, "files"],
  });
}
