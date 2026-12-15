import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Adapter, CanonicalDocument, WriteContext } from "ai-jue-core";
import { filesAt, hashes, equal, safe } from "./personal-sync/skills";

/**
 * Directory mappings reconcile a whole collection. Render against an empty
 * root so siblings never enter the plan, then compare each complete bundle.
 * Core still checks preconditions and applies all new files atomically.
 */
export async function planSelectedSkills(adapter: Adapter, doc: CanonicalDocument, context: WriteContext) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "jue-selected-"));
  try {
    const changes = await adapter.write(doc, { ...context, artifactRoot: stage });
    const pending = [];
    const remaining = new Set(changes);
    for (const id of Object.keys(doc.skills ?? {})) {
      const mains = changes.filter(item => item.path.endsWith("/" + id + "/SKILL.md"));
      if (mains.length !== 1) throw new Error("Expected one SKILL.md for " + id);
      const dir = path.posix.dirname(mains[0].path);
      const expected: Record<string, string> = Object.create(null);
      const bundle = changes.filter(item => item.path.startsWith(dir + "/"));
      for (const item of bundle) {
        const file = item.path.slice(dir.length + 1);
        safe(context.artifactRoot, item.path);
        if (item.kind !== "create" || item.ownership !== "full" || item.scope !== context.scope ||
            !item.afterHash || expected[file] || !remaining.delete(item))
          throw new Error("Unexpected Adapter output for " + id);
        expected[file] = item.afterHash;
      }
      const existing = filesAt(context.artifactRoot, dir);
      if (!existing.size) pending.push(...bundle);
      else if (!equal(hashes(existing), expected))
        throw new Error("Skill conflict at " + dir + ". Compare the body and attachments before merging or renaming.");
    }
    if (remaining.size) throw new Error("Adapter produced files outside the selected skills.");
    return pending;
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
