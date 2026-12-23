const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync, execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const cliPath = path.join(repoRoot, "packages", "ai-jue", "dist", "cli.js");
const nodeModulesPath = path.join(repoRoot, "node_modules");
const roots = [];

function tempDir(label) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), label)));
  roots.push(root);
  return root;
}

function write(root, relativePath, content) {
  const filePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function linkWorkspace(root) {
  fs.symlinkSync(path.join(repoRoot, "packages"), path.join(root, "packages"), "dir");
  fs.symlinkSync(nodeModulesPath, path.join(root, "node_modules"), "dir");
}

function linkAdapters(root, adapterNames) {
  fs.symlinkSync(path.join(repoRoot, "packages"), path.join(root, "packages"), "dir");
  const modulesDir = path.join(root, "node_modules");
  fs.mkdirSync(modulesDir, { recursive: true });
  for (const adapterName of adapterNames) {
    fs.symlinkSync(
      path.join(repoRoot, "packages", adapterName),
      path.join(modulesDir, adapterName),
      "dir",
    );
  }
}

function writeNeutralPreset(root) {
  write(root, "node_modules/jue-preset-neutral/package.json", JSON.stringify({
    name: "jue-preset-neutral",
    version: "1.0.0",
  }, null, 2) + "\n");
}

function run(root, home, args, expectedStatus = 0) {
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: root,
    env: {
      ...process.env,
      JUE_HOME: undefined, HOME: home,
      USERPROFILE: home,
      AI_JUE_DISABLE_AUTO_INSTALL: "1",
      NODE_PATH: process.env.NODE_PATH
        ? `${nodeModulesPath}${path.delimiter}${process.env.NODE_PATH}`
        : nodeModulesPath,
    },
    encoding: "utf8",
  });
  if (result.status !== expectedStatus) {
    throw new Error(
      `Expected exit ${expectedStatus}, got ${result.status}: jue ${args.join(" ")}\n${result.stdout}\n${result.stderr}`,
    );
  }
  return result;
}

function assertFile(root, relativePath) {
  const filePath = path.join(root, relativePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing expected file: ${relativePath}`);
  }
}

function assertNoPath(root, relativePath) {
  if (fs.existsSync(path.join(root, relativePath))) {
    throw new Error(`Unexpected path exists: ${relativePath}`);
  }
}

function scenarioExtractionAndAdaptation() {
  const root = tempDir("jue-mvp-extract-");
  const project = path.join(root, "project");
  const home = path.join(root, "home");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  linkWorkspace(project);

  write(project, "CLAUDE.md", "Global Claude context\n");
  write(project, ".claude/rules/style.md", "---\nglobs: '*.ts'\n---\nUse strict TypeScript.\n");
  write(project, ".claude/skills/demo/SKILL.md", "---\nname: demo\ndescription: Demo skill\n---\nDemo skill body.\n");
  write(project, ".claude/skills/demo/references/guide.md", "Nested reference\n");
  write(project, ".claude/skills/demo/scripts/check.js", "export default true;\n");
  write(project, ".claude/skills/demo/assets/template.txt", "Template\n");
  write(project, ".mcp.json", JSON.stringify({
    mcpServers: {
      docs: { command: "node", args: ["docs.js"], env: { TOKEN: "${TOKEN}" } },
    },
  }));

  run(project, home, ["init", "--from", "claude", "--dry-run", "--yes"]);
  assertNoPath(project, ".agents");
  assertNoPath(project, "jue.config.js");

  run(project, home, ["init", "--from", "claude", "--yes"]);
  assertFile(project, "AGENTS.md");
  assertFile(project, ".agents/rules/style.md");
  assertFile(project, ".agents/skills/demo/references/guide.md");
  assertFile(project, ".agents/skills/demo/scripts/check.js");
  assertFile(project, ".agents/skills/demo/assets/template.txt");
  assertFile(project, ".agents/mcp.json");

  run(project, home, ["apply", "--adapter", "codex", "--dry-run"]);
  assertFile(project, ".agents/skills/demo/SKILL.md");
  run(project, home, ["apply", "--adapter", "codex"]);
  assertFile(project, ".agents/skills/demo/SKILL.md");
  assertFile(project, ".agents/skills/demo/references/guide.md");
  assertFile(project, ".agents/skills/demo/scripts/check.js");
  assertFile(project, ".agents/skills/demo/assets/template.txt");
  const agents = fs.readFileSync(path.join(project, "AGENTS.md"), "utf8");
  if (!agents.includes("Global Claude context")) {
    throw new Error("Codex output lost extracted context");
  }
  const canonicalRule = fs.readFileSync(path.join(project, ".agents/rules/style.md"), "utf8");
  if (!canonicalRule.includes("Use strict TypeScript.")) {
    throw new Error("Canonical extraction lost the project rule");
  }
  run(project, home, ["apply", "--adapter", "codex", "--check"]);
}

function scenarioUserScopeReuse() {
  const root = tempDir("jue-mvp-user-scope-");
  const project = path.join(root, "project");
  const home = path.join(root, "home");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  linkAdapters(project, ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]);
  writeNeutralPreset(project);
  write(project, "jue.config.js", `module.exports = {
  presets: ["neutral"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  targets: {
    claude: { artifact: "project" },
    codex: { artifact: "project" },
  },
  context: { global: "Shared user context\\n" },
  skills: {
    demo: {
      content: "Demo skill body\\n",
      references: { "guide.md": "Nested guide\\n" },
    },
  },
  mcp: {
    servers: {
      filesystem: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem"],
        env: { TOKEN: "\${TOKEN}" }, // test-fixture runtime placeholder
      },
    },
  },
};\n`);

  run(project, home, ["apply", "--adapter", "claude", "--adapter", "codex", "--scope", "user"]);
  assertFile(home, ".claude/CLAUDE.md");
  assertFile(home, ".claude/skills/demo/references/guide.md");
  assertFile(home, ".claude.json");
  assertFile(home, ".codex/AGENTS.md");
  assertFile(home, ".agents/skills/demo/references/guide.md");
  assertFile(home, ".codex/config.toml");
  run(project, home, ["apply", "--adapter", "claude", "--adapter", "codex", "--scope", "user", "--check"]);
}

function scenarioSkipUnsupported() {
  const root = tempDir("jue-mvp-skip-unsupported-");
  const project = path.join(root, "project");
  const home = path.join(root, "home");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  linkAdapters(project, ["ai-jue-adapter-claude", "ai-jue-adapter-hermes"]);
  writeNeutralPreset(project);
  write(project, "jue.config.js", `module.exports = {
  presets: ["neutral"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-hermes"],
  targets: {
    claude: { artifact: "project" },
    hermes: { artifact: "workspace" },
  },
  rules: { style: { content: "Project rule\\n" } },
  skills: { demo: { content: "Demo body\\n" } },
};\n`);

  const result = run(project, home, ["apply", "--all", "--skip-unsupported"]);
  const output = `${result.stdout}\n${result.stderr}`;
  if (!output.includes("capability=rules") || !output.includes("level=unsupported")) {
    throw new Error("Missing structured unsupported-capability warning");
  }
  assertFile(project, ".claude/rules/style.md");
  assertFile(project, "skills/general/demo/SKILL.md");
  run(project, home, ["apply", "--all", "--skip-unsupported", "--check"]);
}

function scenarioFrozenRestoreAndCredentialRejection() {
  const root = tempDir("jue-mvp-frozen-restore-");
  const assetRepo = path.join(root, "asset-repo");
  const sourceProject = path.join(root, "source-project");
  const sourceHome = path.join(root, "source-home");
  const restoredProject = path.join(root, "restored-project");
  const restoredHome = path.join(root, "restored-home");
  for (const directory of [assetRepo, sourceProject, sourceHome, restoredProject, restoredHome]) {
    fs.mkdirSync(directory, { recursive: true });
  }
  linkAdapters(sourceProject, ["ai-jue-adapter-claude"]);
  linkAdapters(restoredProject, ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]);
  // Exercise a tracked npm file dependency from a separate checkout.
  const name = "ai-jue-adapter-claude";
  const version = require("../packages/ai-jue-adapter-claude/package.json").version;
  const dir = "vendor/" + name;
  const dependencies = { [name]: "file:" + dir };
  write(assetRepo, "package.json", JSON.stringify({ private: true, dependencies }));
  write(assetRepo, dir + "/package.json", JSON.stringify({ name, version, main: "index.js", peerDependencies: { "ai-jue-core": "^4.0.0" } }));
  write(assetRepo, dir + "/index.js", "module.exports = require(" + JSON.stringify(require.resolve(name)) + ");");
  write(assetRepo, "package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: {
    "": { dependencies }, [dir]: { version }, ["node_modules/" + name]: { resolved: dir, link: true },
  } }));
  fs.mkdirSync(path.join(assetRepo, "node_modules"));
  fs.symlinkSync(path.join(assetRepo, dir), path.join(assetRepo, "node_modules", name), "junction");
  write(assetRepo, "jue.config.js", `module.exports = {
  extensions: ["ai-jue-adapter-claude"],
  targets: { claude: { artifact: "project" } },
  capabilities: {
    external: { source: "file:./vendor/external", type: "skill" },
  },
};\n`);
  write(assetRepo, ".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: Demo\n---\nDemo body\n");
  write(assetRepo, ".agents/skills/demo/references/guide.md", "Asset repository reference\n");
  write(assetRepo, "vendor/external/SKILL.md", "---\nname: external\ndescription: External\n---\nExternal body\n");

  run(sourceProject, sourceHome, ["apply", "--config", assetRepo, "--adapter", "claude"]);
  const git = (...args) => execFileSync("git", ["-c", "core.hooksPath=" + os.devNull, ...args], { cwd: assetRepo });
  git("init", "-q");
  git("add", "package.json", "package-lock.json", "jue.config.js", "vendor", ".agents");
  git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "snapshot");

  run(restoredProject, restoredHome, [
    "apply", "--config", assetRepo, "--adapter", "claude", "--scope", "user", "--check", "--frozen",
  ], 3);
  assertNoPath(restoredHome, ".claude");
  run(restoredProject, restoredHome, [
    "apply", "--config", assetRepo, "--adapter", "claude", "--scope", "user", "--dry-run", "--frozen",
  ]);
  assertNoPath(restoredHome, ".claude");
  run(restoredProject, restoredHome, [
    "apply", "--config", assetRepo, "--adapter", "claude", "--scope", "user", "--frozen",
  ]);
  assertFile(restoredHome, ".claude/skills/demo/references/guide.md");
  assertFile(restoredHome, ".claude/skills/external/SKILL.md");
  run(restoredProject, restoredHome, [
    "apply", "--config", assetRepo, "--adapter", "claude", "--scope", "user", "--check", "--frozen",
  ]);
  git("diff", "--exit-code", "HEAD");

  const badProject = path.join(root, "bad-project");
  fs.mkdirSync(badProject, { recursive: true });
  linkAdapters(badProject, ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]);
  write(badProject, ".claude/skills/bad/SKILL.md", "---\nname: bad\ndescription: Bad fixture\n---\nconst token = 'sk-live-test-fixture';\n");
  run(badProject, restoredHome, ["init", "--from", "claude", "--yes"], 1);
  assertNoPath(badProject, ".agents");
  run(badProject, restoredHome, ["apply", "--from", "claude", "--adapter", "codex"], 1);
  assertNoPath(badProject, ".agents");

  const badAssetRepo = path.join(root, "bad-asset-repo");
  fs.mkdirSync(badAssetRepo, { recursive: true });
  writeNeutralPreset(badAssetRepo);
  write(badAssetRepo, "jue.config.js", `module.exports = {
  presets: ["neutral"],
  extensions: ["ai-jue-adapter-codex"],
  targets: { codex: { artifact: "project" } },
};\n`);
  write(badAssetRepo, ".agents/skills/bad/SKILL.md", "---\nname: bad\ndescription: Bad fixture\n---\nconst token = 'sk-live-test-fixture';\n");
  run(restoredProject, restoredHome, ["apply", "--config", badAssetRepo, "--adapter", "codex"], 1);
  assertNoPath(restoredProject, ".agents");
}

function main() {
  try {
    scenarioExtractionAndAdaptation();
    console.log("MVP scenario 1 passed: extract and adapt existing project assets.");
    scenarioUserScopeReuse();
    console.log("MVP scenario 2 passed: user-scope reuse across Agents.");
    scenarioSkipUnsupported();
    console.log("MVP scenario 3 passed: multi-target unsupported-capability tolerance.");
    scenarioFrozenRestoreAndCredentialRejection();
    console.log("MVP scenario 4 passed: frozen cross-device restore and credential rejection.");
  } finally {
    for (const root of roots.reverse()) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
}

main();
