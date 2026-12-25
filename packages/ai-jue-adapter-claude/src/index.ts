import { defineExtension } from "ai-jue-core";
import type { Adapter } from "ai-jue-core";
import { confirm } from "./confirm";
import { read } from "./read";
import { write } from "./write";

const claudeCodeAdapter: Adapter = {
  id: "claude-code",
  metadata: {
    aliases: ["claude", "claude-code"],
    configKey: "claude",
    defaultArtifact: "project",
    artifacts: [
      { id: "project", aliases: ["workspace", "auto"] },
      { id: "plugin", aliases: ["bundle", "compatible-bundle"] },
    ],
    skillRoots: { project: ".claude/skills", user: ".claude/skills" },
    discovery: [".claude", "CLAUDE.md"],
    inventoryDiscovery: [".claude", "CLAUDE.md", ".claude.json"],
  },
  supportedScopes: ["project", "user"],
  capabilities: {
    rules: "supported",
    commands: "supported",
    skills: "supported",
    agents: "supported",
    hooks: "supported",
    mcp: "supported",
  },
  read,
  write,
  confirm,
};

export default defineExtension({ adapters: [claudeCodeAdapter] });
