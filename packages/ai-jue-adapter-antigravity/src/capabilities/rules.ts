import fs from "fs";
import path from "path";
import * as yaml from "js-yaml";
import type { ArtifactChange, CapabilityMapping } from "ai-jue-core";
import { assertCapabilityItemName, hashArtifactContent, parseFrontmatter } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

const TRIGGERS = new Set(["always_on", "model_decision", "glob", "manual"]);

function render(attributes: Record<string, unknown>, body: string): string {
  // A rule read back as a project input can acquire a different property order.
  return `---\n${yaml.dump(attributes, { lineWidth: -1, noRefs: true, sortKeys: true }).trim()}\n---\n\n${body.trim()}\n`;
}

function triggerFor(entry: Record<string, unknown>): string {
  if (entry.globs !== undefined) return "glob";
  if (entry.alwaysApply === true) return "always_on";
  return typeof entry.trigger === "string" && TRIGGERS.has(entry.trigger) ? entry.trigger : "model_decision";
}

function ruleDir(root: string, kind: AntigravityArtifactKind, scope: "project" | "user"): string {
  return path.join(componentRoot(root, kind, scope), "rules");
}

export function rules(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<Record<string, unknown>> {
  return {
    read(root) {
      const dir = ruleDir(root, kind, scope);
      if (!fs.existsSync(dir)) return undefined;
      const result: Record<string, unknown> = {};
      for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
        const file = path.join(dir, entry.name);
        const parsed = parseFrontmatter(fs.readFileSync(file, "utf8"));
        const attributes = parsed.attributes as Record<string, unknown>;
        if (typeof attributes.trigger !== "string" || !TRIGGERS.has(attributes.trigger)) continue;
        const name = entry.name.slice(0, -3);
        const item: Record<string, unknown> = { ...attributes, content: parsed.body.trim(), prompt: parsed.body.trim() };
        if (attributes.trigger === "always_on") item.alwaysApply = true;
        if (attributes.trigger !== "glob") delete item.globs;
        result[name] = item;
      }
      return Object.keys(result).length > 0 ? result : undefined;
    },
    write(root, value, target, applyScope = scope) {
      const dir = ruleDir(root, kind, scope);
      const changes: ArtifactChange[] = [];
      const declaredNames = new Set(Object.keys(value ?? {}));
      if (fs.existsSync(dir)) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
          const name = entry.name.slice(0, -3);
          if (declaredNames.has(name)) continue;
          const file = path.join(dir, entry.name);
          const existing = fs.readFileSync(file);
          changes.push({
            target,
            kind: "delete",
            ownership: "full",
            scope: applyScope,
            path: path.relative(root, file).split(path.sep).join("/"),
            beforeHash: hashArtifactContent(existing),
            afterHash: null,
            risk: "low",
            requiresApproval: false,
            atomicState: "planned",
          });
        }
      }
      for (const [name, raw] of Object.entries(value ?? {})) {
        assertCapabilityItemName(name);
        const entry = raw as Record<string, unknown>;
        const attributes: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(entry)) {
          if (key !== "content" && key !== "prompt" && key !== "alwaysApply") attributes[key] = item;
        }
        attributes.trigger = triggerFor(entry);
        if (attributes.trigger === "glob") {
          const globs = entry.globs;
          attributes.globs = Array.isArray(globs) ? globs.join(", ") : String(globs ?? "*");
        } else {
          delete attributes.globs;
        }
        if (typeof attributes.description !== "string" || !attributes.description.trim()) {
          attributes.description = `ai-jue generated rule: ${name}`;
        }
        const body = String(entry.content ?? entry.prompt ?? "").trim();
        const rendered = render(attributes, body);
        const file = path.join(dir, `${name}.md`);
        const exists = fs.existsSync(file);
        const existing = exists ? fs.readFileSync(file, "utf8") : undefined;
        if (existing === rendered) continue;
        changes.push({
          target,
          kind: exists ? "update" : "create",
          ownership: "full",
          scope: applyScope,
          path: path.relative(root, file).split(path.sep).join("/"),
          beforeHash: exists ? hashArtifactContent(existing!) : null,
          afterHash: hashArtifactContent(rendered),
          content: rendered,
          risk: "low",
          requiresApproval: false,
          atomicState: "planned",
        });
      }
      return changes;
    },
  };
}
