import type { ArtifactChange } from "ai-jue-core";
import { equal, equivalentSkills, filesAt, hashes, parseBoundSkillKey, planFiles, skillName, skillNames, safe, type Fingerprints } from "./skills";
import { normalizePersonalSyncChanges } from "./transaction";

/** Plan against frozen staged assets and independently authorized binding baselines. */
export function planPersonalSyncReceive(
  home: string, stage: string, targets: readonly string[], selected: readonly string[],
  directories: Record<string, string>, base: Record<string, Fingerprints>,
  accept: string, affected?: Set<string>,
) {
  const pending: string[] = [], conflicts: string[] = [];
  const groups = new Map<string, { keys: string[]; changes: ArtifactChange[] }>();
  let matched = false;
  const next = { ...base };
  const boundSkills = affected ? [] : Object.keys(base).map(key => parseBoundSkillKey(key, targets));
  for (const target of targets) {
    const relative = directories[target];
    const names = affected ?? new Set([
      ...skillNames(stage, relative),
      ...boundSkills
        .filter((key) => key.target === target)
        .map((key) => key.name),
    ]);
    for (const name of names) {
      if (selected.length && !selected.includes(name)) continue;
      const key = target + "/" + skillName(name),
        dir = relative + "/" + name;
      const physical = safe(home, dir);
      const group = groups.get(physical) ?? { keys: [], changes: [] };
      groups.set(physical, group);
      group.keys.push(key);
      const local = filesAt(home, dir),
        remote = filesAt(stage, dir);
      const original = base[key] ?? {},
        current = hashes(local),
        desired = hashes(remote);
      const accepted = accept === key;
      if (accepted) matched = true;
      // Accepting a remote version never authorizes deleting a local skill.
      if (!remote.size) {
        if (accepted) throw new Error("Remote skill is absent. Local copy preserved.");
        delete next[key];
        continue;
      }
      if (equivalentSkills(local, remote)) {
        if (accepted || base[key]) next[key] = current;
        continue;
      }
      if (!accepted && !equal(current, original)) {
        if (equal(desired, original)) pending.push(key);
        else conflicts.push(key);
        continue;
      }
      group.changes.push(...planFiles(dir, local, remote));
      next[key] = desired;
    }
  }
  // File-level deduplication cannot supply a missing logical authorization.
  // Defer the entire physical skill if any bound member still needs review.
  const blocked = new Set([...pending, ...conflicts]);
  const changes: ArtifactChange[] = [];
  for (const group of groups.values()) {
    if (group.changes.length && group.keys.some(key => blocked.has(key))) {
      for (const key of group.keys) {
        if (!blocked.has(key)) conflicts.push(key);
        if (Object.prototype.hasOwnProperty.call(base, key)) next[key] = base[key];
        else delete next[key];
      }
    } else changes.push(...group.changes);
  }
  const physicalChanges = normalizePersonalSyncChanges(home, changes);
  return { physicalChanges, pending, conflicts, next, matched };
}
