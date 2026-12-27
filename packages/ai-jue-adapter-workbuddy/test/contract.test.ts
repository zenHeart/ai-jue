import path from "path";
import { describe, expect, it } from "vitest";
import type { CanonicalDocument } from "ai-jue-core";
import { defineAdapterContractSuite } from "ai-jue-core/testkit";
import extension from "../src";

const adapter = extension.adapters[0];
const syntheticCanonical: CanonicalDocument = {
  context: { global: "WorkBuddy project context." },
  skills: {
    review: {
      name: "review",
      description: "Review the sample.",
      content: "Read references/checklist.md.",
      prompt: "Read references/checklist.md.",
      references: { "checklist.md": "Check the sample.\n" },
      allowedTools: ["Read"],
      userInvocable: false,
    },
  },
  mcp: { servers: { "team.v1": { command: "node", args: ["example.mjs"] } } },
};

defineAdapterContractSuite({
  testApi: { describe, expect, it },
  adapter: { target: adapter.id, read: adapter.read, write: adapter.write },
  syntheticCanonical,
  nativeFixtures: [{ name: "project", root: path.join(__dirname, "../fixtures/project") }],
  unmanagedFieldCases: [{
    name: "unrelated MCP configuration",
    relativePath: ".mcp.json",
    seedContent: JSON.stringify({ unrelated: { keep: true }, mcpServers: { neighbor: { command: "other" } } }),
    assertPreserved: (content) => expect(JSON.parse(content)).toMatchObject({
      unrelated: { keep: true },
      mcpServers: { neighbor: { command: "other" }, "team.v1": { command: "node", args: ["example.mjs"] } },
    }),
  }],
});
