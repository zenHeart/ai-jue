import path from "path";
import { extractManagedContent, managedMarkdownFile } from "ai-jue-core";
import type { CapabilityMapping } from "ai-jue-core";

/** Antigravity keeps project and personal always-on context in AGENTS.md. */
export function context(scope: "project" | "user"): CapabilityMapping<{ global?: string }> {
  const managed = managedMarkdownFile({
    filePath: (root) => scope === "user"
      ? path.join(root, ".gemini", "AGENTS.md")
      : path.join(root, "AGENTS.md"),
  });
  return {
    read(root) {
      const raw = managed.read(root);
      if (typeof raw !== "string") return undefined;
      const global = extractManagedContent(raw).trim();
      return global ? { global } : undefined;
    },
    write(root, value, target, scope) {
      if (value?.global === undefined) return [];
      return managed.write(root, value.global, target, scope);
    },
  };
}
