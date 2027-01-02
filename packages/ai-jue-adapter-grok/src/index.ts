import path from "path";
import {
  defineExtension, directoryPerItem, readCapabilities,
  scopedArtifactKind, toCanonicalDocument, writeCapabilities,
  type Adapter,
} from "ai-jue-core";

// Shared skills are a native Grok projection. Keep Grok-private skills
// untouched; directory ownership remains with the common executor.
const mappings = {
  skills: directoryPerItem({
    dirPath: root => path.join(root, ".agents/skills"),
    mainFileName: "SKILL.md",
    bundleKeys: ["references", "scripts", "assets", "files"],
  }),
};

function assertProjectArtifact(context: Parameters<Adapter["read"]>[0]): void {
  const kind = scopedArtifactKind(context, "project");
  if (kind !== undefined && kind !== "project") {
    throw new Error("Grok supports only the shared project Artifact.");
  }
}

const adapter: Adapter = {
  id: "grok",
  metadata: {
    aliases: ["grok"],
    configKey: "grok",
    artifacts: [{ id: "project", aliases: ["workspace", "auto"] }],
    defaultArtifact: "project",
    readsProjectInstructions: false,
    writesProjectInstructions: false,
    discovery: [".grok"],
    skillRoots: { project: ".agents/skills", user: ".agents/skills" },
    inventorySkillRoots: [{ project: ".grok/skills", user: ".grok/skills" }],
  },
  capabilities: {
    skills: "supported",
    rules: "unsupported",
    commands: "unsupported",
    agents: "unsupported",
    hooks: "unsupported",
    mcp: "unsupported",
  },
  supportedScopes: ["project", "user"],
  async read(context) {
    assertProjectArtifact(context);
    return toCanonicalDocument(readCapabilities(mappings, context.artifactRoot));
  },
  async write(canonical, context) {
    assertProjectArtifact(context);
    return writeCapabilities(mappings, canonical, context.artifactRoot, "grok", context.scope);
  },
  async confirm(_results, context) {
    assertProjectArtifact(context);
    return { target: "grok", status: "unconfirmed", evidence: "Native Grok skill discovery has not been verified." };
  },
};

export default defineExtension({ adapters: [adapter] });
