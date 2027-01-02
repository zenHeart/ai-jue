import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { defineAdapterContractSuite } from "ai-jue-core/testkit";
import extension from "../src";

const adapter = extension.adapters[0];
const syntheticCanonical: CanonicalDocument = {
  skills: {
    review: {
      name: "review",
      description: "Review the sample.",
      content: "Read references/checklist.md.",
      prompt: "Read references/checklist.md.",
      references: { "checklist.md": "Check the sample.\n" },
    },
  },
};
defineAdapterContractSuite({
  testApi: { describe, expect, it },
  adapter: { target: adapter.id, read: adapter.read, write: adapter.write },
  syntheticCanonical,
  nativeFixtures: [{ name: adapter.metadata!.defaultArtifact, root: path.join(__dirname, "../fixtures/project") }],
  unmanagedFieldCases: [{
    name: "native Grok original",
    relativePath: ".grok/skills/review/SKILL.md",
    seedContent: "private original",
    assertPreserved: content => expect(content).toBe("private original"),
  }],
});
describe("Grok provider", () => {
  it("declares the 3.2.8 shared-skill boundary without claiming other capabilities", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-grok-contract-"));
    try {
      const ctx = { artifactRoot: root, scope: "user" as const };
      expect(adapter.id).toBe("grok");
      expect(adapter.metadata).toMatchObject({
        artifacts: [{ id: "project", aliases: ["workspace", "auto"] }],
        defaultArtifact: "project",
        readsProjectInstructions: false,
        writesProjectInstructions: false,
        skillRoots: { project: ".agents/skills", user: ".agents/skills" },
        inventorySkillRoots: [{ project: ".grok/skills", user: ".grok/skills" }],
      });
      expect(adapter.supportedScopes).toEqual(["project", "user"]);
      expect(adapter.capabilities).toEqual({
        skills: "supported", rules: "unsupported", commands: "unsupported",
        agents: "unsupported", hooks: "unsupported", mcp: "unsupported",
      });
      const changes = await adapter.write(syntheticCanonical, ctx);
      expect(changes.length).toBeGreaterThan(0);
      expect(changes.every(change => change.target === "grok" && change.scope === "user" && change.path.startsWith(".agents/skills/"))).toBe(true);
      expect(fs.readdirSync(root)).toEqual([]);
      applyChangesOrThrow(root, changes);
      expect(await adapter.read(ctx)).toEqual(syntheticCanonical);
      expect(await adapter.write(syntheticCanonical, ctx)).toEqual([]);
      expect(await adapter.confirm([], ctx)).toMatchObject({ target: "grok", status: "unconfirmed" });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("rejects a non-project Artifact before planning or writing", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-grok-artifact-"));
    try {
      await expect(adapter.write(syntheticCanonical, {
        artifactRoot: root, scope: "project", artifactKind: "plugin",
      })).rejects.toThrow("shared project Artifact");
      expect(fs.readdirSync(root)).toEqual([]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
