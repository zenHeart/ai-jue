import { defineExtension } from "ai-jue-core";
import type { Adapter } from "ai-jue-core";
import { confirm } from "./confirm";
import { read } from "./read";
import { write } from "./write";

const antigravityAdapter: Adapter = {
  id: "antigravity",
  metadata: {
    aliases: ["agy", "antigravity"],
    configKey: "antigravity",
    defaultArtifact: "project",
    artifacts: [
      { id: "project", aliases: ["workspace", "auto"] },
      { id: "plugin", aliases: ["bundle"] },
    ],
    readsProjectInstructions: true,
    skillRoots: { project: ".agents/skills", user: ".gemini/config/skills" },
    discovery: [".agents", "AGENTS.md", "plugin.json", ".antigravity-plugin"],
  },
  capabilities: {
    rules: "supported",
    commands: "degraded",
    skills: "supported",
    agents: "supported",
    hooks: "supported",
    mcp: "supported",
  },
  supportedScopes: ["project", "user"],
  read,
  write,
  confirm,
};

export default defineExtension({ adapters: [antigravityAdapter] });
