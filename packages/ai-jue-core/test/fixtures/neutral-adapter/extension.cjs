const fs = require("node:fs");
const path = require("node:path");
const { defineExtension, mergedJsonFile, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core");

// Exercise only public exports from the independently installed Core package.
function adapter(id, filename) {
  const mapping = mergedJsonFile({ filePath: root => path.join(root, filename), key: "features" });
  return {
    id, metadata: { artifacts: [{ id: "project" }], defaultArtifact: "project" },
    capabilities: {
      ...Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(type => [type, "unsupported"])),
      "neutral/badge": "supported",
    },
    read: async ({ artifactRoot }) => ({ extensions: mapping.read(artifactRoot) }),
    write: async (doc, { artifactRoot }) => mapping.write(artifactRoot, doc.extensions, id),
    confirm: async () => ({target: id, status: "unconfirmed"}),
  };
}

exports.default = defineExtension({
  capabilities: [{
    type: "neutral/badge", version: "1.0.0",
    schema: { parse(value) {
      if (typeof value !== "string" || !value.trim()) throw Error("expected non-empty badge");
      return value;
    } },
    load: async ({ sourceDir }) => fs.readFileSync(path.join(sourceDir, "badge.txt"), "utf8").trim(),
    merge: (_, right) => right,
  }],
  adapters: [adapter("fixture", "neutral.json"), adapter("mirror", "mirror.json")],
});
