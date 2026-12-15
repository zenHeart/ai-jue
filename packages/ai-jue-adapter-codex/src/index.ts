import { defineExtension } from "ai-jue-core";
import type { Adapter } from "ai-jue-core";
import { confirm } from "./confirm";
import { read } from "./read";
import { write } from "./write";

const codexAdapter: Adapter = {
  id: "codex",
  metadata: {
    aliases: ["codex"],
    configKey: "codex",
    defaultArtifact: "project",
    artifacts: [
      { id: "project", aliases: ["workspace", "auto"] },
      { id: "plugin", aliases: ["bundle", "compatible-bundle"] },
    ],
    readsProjectInstructions: true,
    skillRoots: { project: ".agents/skills", user: ".agents/skills" },
    discovery: ["AGENTS.md", ".agents/skills", ".codex"],
  },
  capabilities: {
    rules: "degraded", // Codex has no separate Rules directory; rules fold into AGENTS.md via context
    commands: "degraded", // Codex's custom-commands was deprecated; this is documented honestly
    skills: "supported",
    agents: "supported",
    hooks: "supported",
    mcp: "degraded",
  },
  supportedScopes: ["project", "user"],
  read,
  write,
  confirm,
};

export default defineExtension({ adapters: [codexAdapter] });
