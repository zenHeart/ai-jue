import path from "path";
import type { CapabilityMapping } from "ai-jue-core";
import { mergedJsonFile } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

const TOOL_EVENTS = new Set(["PreToolUse", "PostToolUse"]);

function asArray(value: unknown): Record<string, unknown>[] {
  if (typeof value === "string") return [{ type: "command", command: value }];
  if (Array.isArray(value)) return value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"));
  return value && typeof value === "object" ? [value as Record<string, unknown>] : [];
}

function toNative(canonical: Record<string, unknown>): Record<string, unknown> {
  const groups: Record<string, unknown> = {};
  for (const [event, raw] of Object.entries(canonical)) {
    const handlers = asArray(raw).map((handler) => {
      const { script, commandWindows, ...rest } = handler as Record<string, unknown>;
      const command = typeof script === "string" ? script : typeof rest.command === "string" ? rest.command : undefined;
      const result: Record<string, unknown> = { ...rest };
      delete result.command;
      if (command) result.command = command;
      if (commandWindows !== undefined) result.commandWindows = commandWindows;
      if (!result.type) result.type = "command";
      return result;
    });
    const group = (groups[`jue-${event.toLowerCase()}`] ??= {}) as Record<string, unknown>;
    if (TOOL_EVENTS.has(event)) {
      group[event] = handlers.map((handler) => ({ matcher: handler.matcher ?? "*", hooks: [handler] }));
    } else {
      group[event] = handlers;
    }
  }
  return groups;
}

function toCanonical(native: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const group of Object.values(native)) {
    if (!group || typeof group !== "object" || Array.isArray(group)) continue;
    for (const [event, raw] of Object.entries(group as Record<string, unknown>)) {
      const values = Array.isArray(raw) ? raw : [];
      const handlers: Record<string, unknown>[] = [];
      for (const item of values) {
        if (!item || typeof item !== "object") continue;
        const wrapper = item as Record<string, unknown>;
        const nested = Array.isArray(wrapper.hooks) ? wrapper.hooks : [wrapper];
        for (const nestedItem of nested) {
          if (!nestedItem || typeof nestedItem !== "object") continue;
          const handler = { ...(nestedItem as Record<string, unknown>) };
          if (wrapper.matcher !== undefined) handler.matcher = wrapper.matcher;
          if (typeof handler.command === "string") {
            handler.script = handler.command;
            delete handler.command;
          }
          handlers.push(handler);
        }
      }
      if (handlers.length > 0) result[event] = handlers.length === 1 ? handlers[0] : handlers;
    }
  }
  return result;
}

export function hooks(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<Record<string, unknown>> {
  return mergedJsonFile({
    filePath: (root) => path.join(componentRoot(root, kind, scope), "hooks.json"),
    toCanonical: (native) => toCanonical(native),
    toNative: (canonical) => toNative(canonical),
  });
}

