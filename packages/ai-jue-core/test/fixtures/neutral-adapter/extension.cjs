const fs = require("node:fs");
const path = require("node:path");
const { defineExtension, mergedJsonFile, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core");

// Exercise only public exports from the independently installed Core package.
const mapping = mergedJsonFile({ filePath: root => path.join(root, "neutral.json"), key: "features" });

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
  adapters: [{
    id: "fixture", metadata: { artifacts: [{ id: "project" }], defaultArtifact: "project" },
    capabilities: Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(type => [type, "unsupported"])),
    read: async ({ artifactRoot }) => ({ extensions: mapping.read(artifactRoot) }),
    write: async (doc, { artifactRoot }) => mapping.write(artifactRoot, doc.extensions, "fixture"),
    confirm: async () => ({target: "fixture", status: "unconfirmed"}),
  }]
});
