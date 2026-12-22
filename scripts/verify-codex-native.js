#!/usr/bin/env node
/** Run after npm run build. Only a live Codex plugin confirmation can pass. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { applyChangesOrThrow } = require("ai-jue-core");
const adapter = require("ai-jue-adapter-codex").default.adapters.find(({ id }) => id === "codex");

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-codex-verify-"));
  try {
    const project = { scope: "project", artifactRoot: root, artifactKind: "project" };
    const context = { global: "Keep the source instructions in this project." };
    const skill = { name: "jue-probe", description: "Identify the isolated fixture", content: "Reply JUE_PROBE." };
    const source = { context, skills: { [skill.name]: skill } };
    applyChangesOrThrow(root, await adapter.write(source, project));
    const current = await adapter.read(project);
    assert.deepEqual(current.context, context);
    assert.equal(current.skills[skill.name].content, skill.content);
    console.log("Codex project instructions and skill read back.");

    // Transfer only the portable skill. Stage the generated plugin, never the project.
    const plugin = {
      scope: "project",
      artifactKind: "plugin",
      artifactRoot: path.join(root, "plugin"),
      pluginManifest: { name: "jue-native-probe", version: "0.1.0", description: "Isolated Jue plugin check" },
    };
    fs.mkdirSync(plugin.artifactRoot);
    const changes = await adapter.write({ skills: current.skills }, plugin);
    const results = applyChangesOrThrow(plugin.artifactRoot, changes);
    const readback = await adapter.read(plugin);
    assert.equal(readback.skills[skill.name].content, skill.content);
    const { status, evidence } = await adapter.confirm(results, plugin);
    if (status !== "confirmed") throw new Error(`Codex plugin ${status}: ${evidence}`);
    console.log(evidence);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("Codex native verify FAILED:", error.message);
  process.exitCode = 1;
});
