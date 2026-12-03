import fs from "fs";
import path from "path";
import { extractManagedContent, managedMarkdownFile } from "ai-jue-core";
import type { ApplyScope, CapabilityMapping } from "ai-jue-core";

/**
 * `context.global` maps to Hermes's `MEMORY.md`: a real, user-authored,
 * per-HERMES_HOME memory/context file — verified against a live installation
 * (`D:\<home>\.hermes\MEMORY.md` on a real, running Hermes gateway), which
 * Hermes's own `common/RULE.md` docs describe as where "用户信息" and
 * project-specific conventions live, analogous to Claude Code's `CLAUDE.md`.
 *
 * Unlike Claude's `CLAUDE.md`, no `@import`-style directive was found on the
 * verified instance (it references `common/RULE.md`/`common/env.md` in plain
 * prose, not a resolvable import syntax), so read() only needs to extract the
 * Jue-managed block — no custom import resolution — and write() reuses the
 * generic managed-markdown-file mapping unchanged.
 *
 * The returned Canonical shape is `{global: string}` (matching
 * `ContextSchema`), NOT the bare string. The kit's `readCapabilities`
 * places the result under `canonical.context`, and the schema requires
 * an object there.
 */
export function context(scope: ApplyScope = "project"): CapabilityMapping<{ global?: string }> {
  const filePath = (root: string) => path.join(root, scope === "user" ? "memories" : "", "MEMORY.md");
  const managed = managedMarkdownFile({ filePath });
  return {
    read(root) {
      const targetPath = filePath(root);
      if (!fs.existsSync(targetPath)) return undefined;
      const inner = extractManagedContent(fs.readFileSync(targetPath, "utf8")).trim();
      if (!inner) return undefined;
      return { global: inner };
    },
    write(root, value, target) {
      if (!value || value.global === undefined) return [];
      return managed.write(root, value.global, target);
    },
  };
}
