import path from "node:path";
import { describe, expect, it } from "vitest";
import { defineOutputLifecycleSuite } from "ai-jue-core/testkit";

const cli = path.resolve(__dirname, "../dist/cli.js");
const testApi = { describe, expect, it };
const claude = path.resolve(__dirname, "../../ai-jue-adapter-claude");
const workbuddy = path.resolve(__dirname, "../../ai-jue-adapter-workbuddy");
const command = { prompt: "old-command-marker" };
const current = { prompt: "current-command-marker" };
const servers = { "team.v2": { command: "node", args: ["new.js"] } };

for (const [adapter, extension] of [["claude", claude], ["workbuddy", workbuddy]]) {
  defineOutputLifecycleSuite({
    testApi, cli, adapter, extension,
    file: "." + adapter + "/commands/team.v1.md",
    initial: { commands: { "team.v1": command, "team.v2": current } },
    remaining: { commands: { "team.v2": current } },
  });
  defineOutputLifecycleSuite({
    testApi, cli, adapter, extension,
    file: ".mcp.json", keys: ["mcpServers", "team.v1"],
    initial: { mcp: { servers: { ...servers, "team.v1": { command: "node", args: ["old.js"] } } } },
    remaining: { mcp: { servers } },
  });
}

for (const kind of ["agents", "rules", "hooks"]) {
  const hooks = kind === "hooks";
  const remaining = { commands: { active: current } };
  defineOutputLifecycleSuite({
    testApi, cli, adapter: "claude", extension: claude,
    file: hooks ? ".claude/settings.json" : ".claude/" + kind + "/team.v1.md",
    keys: hooks ? ["hooks"] : [],
    initial: { ...remaining, [kind]: hooks
      ? { PreToolUse: { type: "command", matcher: "Write", script: "echo fixture" } }
      : { "team.v1": command } },
    remaining,
  });
}
