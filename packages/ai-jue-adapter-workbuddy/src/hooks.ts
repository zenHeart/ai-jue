import path from "path";
import { mergedJsonFile, type CanonicalDocument, type HookObject } from "ai-jue-core";

type Hooks = NonNullable<CanonicalDocument["hooks"]>;
const events = new Set([
  "PreToolUse", "PostToolUse", "PostToolUseFailure", "SessionStart", "SessionEnd",
  "Stop", "SubagentStart", "SubagentStop", "UserPromptSubmit", "Notification",
  "PermissionRequest", "PreCompact",
]);

function assertEvent(event: string) {
  if (!events.has(event)) throw new Error(`Unsupported WorkBuddy hook event: ${event}`);
}

export const hooks = mergedJsonFile<Hooks>({
  filePath: (root) => path.join(root, ".workbuddy", "settings.json"),
  key: "hooks",
  toCanonical(native) {
    const result: Hooks = {};
    for (const [event, groups] of Object.entries(native)) {
      assertEvent(event);
      if (!Array.isArray(groups)) throw new Error("Invalid WorkBuddy hook group");
      const entries: HookObject[] = [];
      for (const group of groups) {
        if (!Array.isArray(group.hooks)) throw new Error("Invalid WorkBuddy hooks");
        for (const { command, type, ...options } of group.hooks) {
          if (type !== "command" || typeof command !== "string") {
            throw new Error("WorkBuddy conversion requires command hooks");
          }
          entries.push({ ...options, type, script: command, ...(group.matcher !== undefined && { matcher: group.matcher }) });
        }
      }
      if (entries.length) result[event] = entries.length === 1 ? entries[0] : entries;
    }
    return result;
  },
  toNative(value) {
    return Object.fromEntries(Object.entries(value).map(([event, value]) => {
      assertEvent(event);
      const entries = typeof value === "string" ? [{ script: value }] : Array.isArray(value) ? value : [value];
      return [event, entries.map(({ script, commandWindows, matcher, type = "command", tools, ...options }) => {
        if (type !== "command" || tools !== undefined) throw new Error("Unsupported WorkBuddy hook type or tool restriction");
        const command = process.platform === "win32" ? commandWindows ?? script : script;
        return { ...(matcher !== undefined && { matcher }), hooks: [{ ...options, type, command }] };
      })];
    }));
  },
});
