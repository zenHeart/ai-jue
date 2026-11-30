import { defineExtension } from "ai-jue-core";
import type { Adapter } from "ai-jue-core";
import { confirm } from "./confirm";
import { read } from "./read";
import { write } from "./write";

const cursorAdapter: Adapter = {
  id: "cursor",
  metadata: {
    aliases: ["cursor"],
    configKey: "cursor",
    defaultArtifact: "project",
    artifacts: [
      { id: "project", aliases: ["workspace", "auto"] },
      { id: "plugin", aliases: ["bundle"] },
    ],
    discovery: [".cursor"],
  },
  capabilities: {
    rules: "supported",
    commands: "supported",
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

export default defineExtension({ adapters: [cursorAdapter] });
