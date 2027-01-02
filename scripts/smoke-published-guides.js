// Run the bilingual walkthrough outside the monorepo so workspace packages cannot satisfy imports.
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const docs = path.resolve(__dirname, "../packages/docs");
const read = (file) => fs.readFileSync(file, "utf8");
function put(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

// Only pass known arguments to the installed binary. Never evaluate a Markdown code block.
function guide(name) {
  const files = ["", "en"].map((locale) =>
    read(path.join(docs, locale, "guide", name + ".md")),
  );
  const blocks = files.map((file) => file.match(/^```[\s\S]*?^```$/gm));
  assert.deepEqual(blocks[0], blocks[1], name);
  return files[0];
}

const discover = guide("discover-assets");
const start = guide("getting-started");
const migration = guide("migration");
const presets = guide("presets");
const personal = guide("user-scope-and-reuse");
const config = guide("configuration-guide");
const candidate = process.argv.includes("--candidate");
const upgradeFrom = process.argv.find(arg => arg.startsWith("--upgrade-from="))?.slice("--upgrade-from=".length);
if (upgradeFrom !== undefined) assert.ok(candidate && upgradeFrom, "Upgrade requires a candidate and baseline version.");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-guides-")));
const home = path.join(tmp, "home");
const project = path.join(tmp, "project");
const other = path.join(tmp, "other");
const env = {
  PATH: process.env.PATH,
  SHELL: "/bin/bash",
  npm_config_offline: process.env.npm_config_offline || "false",
  npm_config_logs_dir: path.join(home, "logs"),
  HOME: home,
  USERPROFILE: home,
  npm_config_registry: "https://registry.npmjs.org",
  npm_config_fetch_timeout: "20000",
  npm_config_fetch_retry_mintimeout: "1500",
  npm_config_fetch_retry_maxtimeout: "4000",
  npm_config_userconfig: path.join(home, ".npmrc"),
  // Offline runs need the caller's pre-populated cache. Online installs start clean.
  npm_config_cache: process.env.npm_config_offline === "true"
    ? process.env.npm_config_cache || path.join(os.homedir(), ".npm")
    : path.join(home, ".npm"),
};

// npm can keep retrying after SIGTERM, leaving execFileSync blocked beyond its timeout.
// Only run script-free installs in this disposable project with this deadline.
const installOptions = { cwd: project, env, timeout: 120000, killSignal: "SIGKILL", stdio: "inherit" };

function install(...dependencies) {
  execFileSync("npm", ["install", "-D", "--ignore-scripts", "--no-fund", "--no-audit", ...dependencies],
    installOptions);
}

function jue(page, command, cwd = project, expected = 0, diagnostic) {
  if (page) assert.ok(page.split("\n").includes("npx jue " + command), command);
  const bin = path.join(project, "node_modules/ai-jue/dist/cli.js");
  const result = spawnSync(process.execPath, [bin, ...command.split(" ")], {
    cwd, env, encoding: "utf8", timeout: 30000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, command + "\n" + result.stdout + result.stderr);
  if (diagnostic) assert.match(result.stdout + result.stderr, diagnostic, command);
  if (command === "inspect --diagnostics" || command.includes("--dry-run")) return result.stdout + result.stderr;
  return result.stdout.trim();
}

function apply(page, command, cwd = project) {
  jue(page, command + " --dry-run", cwd);
  jue(page, command, cwd);
  jue(page, command + " --check", cwd);
}

// Package a third-party Extension without workspace links or a built-in alias.
function packExtension() {
  const dir = path.join(tmp, "neutral-extension");
  const core = path.join(docs, "../ai-jue-core");
  const peer = { "ai-jue-core": "^" + JSON.parse(read(path.join(core, "package.json"))).version };
  put(path.join(dir, "package.json"), JSON.stringify({
    name: "neutral-extension", version: "1.0.0", exports: "./index.cjs",
    peerDependencies: peer, devDependencies: peer,
  }));
  put(path.join(dir, "index.cjs"), read(path.join(core, "test/fixtures/neutral-adapter/extension.cjs")));
  return packDirectory(dir);
}

function packDirectory(dir) {
  const [pkg] = Object.values(JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json"], { cwd: dir, env })));
  return path.join(dir, pkg.filename);
}

// Execute only known commands, substituting IDs from this isolated installation.
function verifyOutputMoves(page) {
  const cwd = path.join(project, "retained");
  const file = path.join(cwd, ".mcp.json");
  const base = "apply --adapter claude --scope project";
  const current = { "team.v2": { command: "node", args: ["new.js"] } };
  const original = { ...current, "team.v1": { command: "node", args: ["old.js"] } };
  for (const servers of [original, current]) {
    put(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify({
      extensions: ["ai-jue-adapter-claude"], mcp: { servers },
    }));
    jue(null, base, cwd);
  }
  const id = jue(page, base + " --dry-run", cwd).match(/--retire-output ([a-f0-9]{16})/)?.[1];
  assert.ok(id);
  for (const [action, marker, expected] of [["retire", "<digest>", current], ["restore", "<restore-digest>", original]]) {
    const command = base + " --" + action + "-output " + id;
    const example = page.replaceAll("<id>", id);
    const digest = jue(example, command + " --dry-run", cwd).match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
    assert.ok(digest);
    const confirmed = command + " --confirm-plan " + digest;
    const steps = example.replaceAll(marker, digest);
    if (action === "retire") jue(steps, confirmed + " --check", cwd, 3);
    jue(steps, confirmed, cwd);
    jue(null, confirmed + " --check", cwd);
    assert.deepEqual(JSON.parse(read(file)).mcpServers, expected);
  }
  const kit = require(path.join(project, "node_modules/ai-jue-core/testkit"));
  assert.equal(typeof kit.defineOutputLifecycleSuite, "function");
  console.log("Confirmed retirement, recovery and packaged lifecycle testkit verified.");
}

function verifyDetach(page) {
  const cwd = path.join(project, "shared");
  const file = path.join(cwd, ".agents/skills/review/SKILL.md");
  const write = prompt => put(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: ["ai-jue-adapter-codex", "ai-jue-adapter-antigravity"],
    skills: { review: { name: "review", description: "Review", prompt } },
  }));
  write("Original checklist");
  apply(page, "apply --adapter codex --adapter agy", cwd);
  const before = read(file);
  const base = "apply --adapter codex --scope project";
  const id = jue(page, base + " --dry-run", cwd).match(/--detach-consumer antigravity --shared-asset ([a-f0-9]{16})/)?.[1];
  assert.ok(id);
  const command = base + " --detach-consumer antigravity --shared-asset " + id;
  const example = page.replaceAll("<id>", id);
  const digest = jue(example, command + " --dry-run", cwd).match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
  assert.ok(digest);
  const confirmed = command + " --confirm-plan " + digest;
  const steps = example.replaceAll("<digest>", digest);
  jue(steps, confirmed + " --check", cwd, 3);
  jue(steps, confirmed, cwd);
  jue(steps, confirmed + " --check", cwd);
  assert.equal(read(file), before);
  write("Revised checklist");
  apply(null, base, cwd);
  assert.ok(read(file).includes("Revised checklist"));
  console.log("Verified shared registration, confirmation and remaining consumer update.");
}

// Assemble the documented files as data. No command or configuration from Markdown is executed.
function verifyTeamPreset() {
  const example = guide("creating-a-preset");
  const local = guide("local-preset-development");
  verifyOutputMoves(local);
  verifyDetach(local);
  const source = path.join(tmp, "handoff", "team");
  const paths = require("./handoff-fixture")(example, source);
  const manifest = JSON.parse(read(path.join(source, "package.json")));
  assert.deepEqual(Object.keys(manifest).sort(), ["files", "name", "private", "version"]);
  assert.equal(manifest.name, "jue-preset-team");
  const [archive] = Object.values(JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json"], {cwd: source, env})));
  assert.deepEqual(archive.files.map(file => file.path).sort(), [...paths].sort());
  const client = path.join(tmp, "handoff-client");
  put(path.join(client, "package.json"), '{"private":true}');
  execFileSync("npm", ["install", "--offline", "--ignore-scripts", "--no-fund", "--no-audit",
    path.join(source, archive.filename)], {cwd: client, env});

  // Both documented sources should select only the named connection from the full preset.
  const installed = `npm:${manifest.name}@${manifest.version}`;
  for (const [page, connection, sourceRef] of [
    [example, path.join(tmp, "handoff", "connection"), "file:../team"],
    [local, client, installed],
  ]) {
    assert.ok(page.includes(`handbook: { type: "mcp", source: "${sourceRef}" }`));
    put(path.join(connection, "jue.config.js"), "module.exports=" + JSON.stringify({
      extensions: ["ai-jue-adapter-claude"],
      capabilities: { handbook: { type: "mcp", source: sourceRef } },
    }));
    const before = fs.readdirSync(connection);
    const preview = jue(null, "apply --adapter claude --dry-run", connection);
    assert.ok(preview.includes(".mcp.json"));
    assert.deepEqual(fs.readdirSync(connection), before);
    jue(null, "apply --adapter claude", connection);
    jue(null, "apply --adapter claude --check", connection);
    assert.deepEqual(JSON.parse(read(path.join(connection, ".mcp.json"))), {
      mcpServers: { handbook: { type: "http", url: "https://handbook.example.invalid/mcp" } },
    });
    assert.ok(!fs.existsSync(path.join(connection, ".claude")));
    assert.ok(!fs.existsSync(path.join(connection, "CLAUDE.md")));
  }

  const rule = "Include the check command";
  const handoff = "Summarize the change";
  const agent = "Report missing results";
  const context = "Use the team checklist";
  const cases = [
    ["claude codex", {
      "CLAUDE.md": context, ".claude/rules/evidence.md": rule, ".claude/commands/handoff.md": handoff,
      ".claude/agents/verifier.md": agent, ".claude/skills/review/references/team.md": "team marker",
      ".claude/settings.json": "node --version", ".mcp.json": "handbook.example.invalid",
      "AGENTS.md": rule, ".codex/agents/verifier.toml": agent, ".codex/hooks.json": "node --version",
      ".agents/skills/jue-command-handoff/SKILL.md": handoff, ".agents/skills/review/references/team.md": "team marker",
    }],
    ["antigravity", {
      "AGENTS.md": context, ".agents/rules/evidence.md": rule, ".agents/agents/verifier.md": agent,
      ".agents/skills/handoff/SKILL.md": handoff, ".agents/skills/review/references/team.md": "team marker",
      ".agents/hooks.json": "node --version", ".agents/mcp_config.json": "handbook.example.invalid",
    }],
    ["workbuddy", {
      ".codebuddy/CODEBUDDY.md": context, ".codebuddy/rules/evidence.md": rule,
      ".workbuddy/commands/handoff.md": handoff, ".workbuddy/agents/verifier.md": agent,
      ".workbuddy/skills/review/references/team.md": "team marker", ".workbuddy/settings.json": "node --version",
      ".mcp.json": "handbook.example.invalid",
    }],
    ["openclaw", {"AGENTS.md": context, "skills/review/references/team.md": "team marker",
      "hooks/SessionStart/handler.js": "node --version"}],
    ["hermes", {"MEMORY.md": context, "skills/general/review/references/team.md": "team marker",
      "config.yaml": "handbook.example.invalid"}],
  ];
  for (const [names, expected] of cases) {
    const cwd = path.join(client, names);
    const targets = names.split(" ");
    const extensions = targets.map(name => "ai-jue-adapter-" + name);
    if (names === "antigravity") extensions.push("ai-jue-adapter-codex");
    put(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify({presets: ["team"], extensions}));
    let command = "apply --adapter " + targets.join(" --adapter ");
    if (names === "hermes") {
      jue(null, command, cwd, 2);
      assert.deepEqual(fs.readdirSync(cwd), ["jue.config.js"]);
      command += " --skip-unsupported";
    }
    const page = targets.length === 2 ? local : null;
    jue(page, command + " --dry-run", cwd);
    assert.deepEqual(fs.readdirSync(cwd), ["jue.config.js"]);
    jue(page, command, cwd);
    jue(page, command + " --check", cwd);
    for (const [file, marker] of Object.entries(expected))
      assert.ok(read(path.join(cwd, file)).includes(marker), names + ": " + file);
    if (names === "antigravity") {
      const { mcpServers } = JSON.parse(read(path.join(cwd, ".agents/mcp_config.json")));
      assert.deepEqual(mcpServers.handbook, { url: "https://handbook.example.invalid/mcp" });
      const convert = "apply --from antigravity --adapter codex";
      assert.ok(local.includes("npx jue " + convert + " --dry-run"));
      const source = read(path.join(cwd, "AGENTS.md"));
      for (const suffix of [" --dry-run", " --check", "", ""]) {
        jue(null, convert + suffix, cwd, 1);
        assert.equal(read(path.join(cwd, "AGENTS.md")), source);
        assert.ok(!fs.existsSync(path.join(cwd, ".codex")));
      }
    }
    if (page) {
      assert.ok(read(path.join(cwd, "AGENTS.md")).includes(context));
      assert.ok(!fs.existsSync(path.join(cwd, ".codex/config.toml")));
      assert.match(read(path.join(cwd, ".agents/skills/jue-command-handoff/agents/openai.yaml")), /allow_implicit_invocation: false/);
    }
  }
  // A target with no pending changes still relies on the shared file's current contents.
  const shared = path.join(client, "shared");
  const extensions = ["ai-jue-adapter-codex", "ai-jue-adapter-antigravity"];
  put(path.join(shared, "jue.config.js"), "module.exports=" + JSON.stringify({presets: ["team"], extensions}));
  const together = "apply --adapter codex --adapter antigravity";
  assert.ok(local.includes("npx jue " + together + " --dry-run"));
  for (const suffix of [" --dry-run", " --check", ""]) {
    jue(null, together + suffix, shared, 1);
    assert.deepEqual(fs.readdirSync(shared), ["jue.config.js"]);
  }
  jue(null, "apply --adapter codex", shared);
  const original = read(path.join(shared, "AGENTS.md"));
  assert.ok(original.includes(rule));
  jue(null, together, shared, 1);
  assert.equal(read(path.join(shared, "AGENTS.md")), original);
  assert.ok(!fs.existsSync(path.join(shared, ".agents/rules/evidence.md")));

  // A broken dependency declaration must not replace previously delivered team instructions.
  const nested = path.join(client, "nested");
  const wrapper = path.join(nested, "node_modules/jue-preset-delivery");
  const manifestFile = path.join(wrapper, "package.json");
  const declare = presets => put(manifestFile, JSON.stringify({ name: "jue-preset-delivery", ai: { presets } }));
  put(path.join(wrapper, "AGENTS.md"), "Keep the handoff concise.");
  put(path.join(nested, "jue.config.js"), 'module.exports={presets:["delivery"],extensions:["ai-jue-adapter-codex"]}');
  const command = "apply --adapter codex";
  declare(["team"]);
  apply(null, command, nested);
  const output = path.join(nested, "AGENTS.md");
  const delivered = read(output);
  assert.ok(delivered.includes(context) && delivered.includes(rule) && delivered.includes("Keep the handoff concise."));
  declare("team");
  for (const suffix of [" --dry-run", " --check", ""]) {
    jue(null, command + suffix, nested, 1);
    assert.equal(read(output), delivered);
  }
  declare(["team"]);
  jue(null, command + " --check", nested);
  // A native target file copied into a preset must not look like an empty source.
  put(path.join(wrapper, "mcp.json"), read(path.join(client, ".mcp.json")));
  for (const suffix of [" --dry-run", " --check", ""]) {
    jue(null, command + suffix, nested, 1);
    assert.equal(read(output), delivered);
  }
  console.log("Team preset from both guides verified from an npm archive across six Adapters.");
}

// A trusted local package can provide an existing Adapter ID under a different config key.
function verifyCapturedProvider() {
  const root = path.join(tmp, "captured-client");
  put(path.join(root, "provider/package.json"), JSON.stringify({
    name: "team-provider", version: "1.0.0", main: "index.cjs", peerDependencies: { "ai-jue-core": "^3.0.0" },
  }));
  fs.symlinkSync(path.join(project, "node_modules"), path.join(root, "node_modules"), "dir");
  put(path.join(root, "provider/index.cjs"), `
    const { defineExtension, managedMarkdownFile, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core");
    const file = managedMarkdownFile({ filePath: root => require("node:path").join(root, "handoff.md") });
    exports.default = defineExtension({ adapters: [{
      id: "codex",
      metadata: { configKey: "team", artifacts: [{ id: "project" }], defaultArtifact: "project" },
      capabilities: Object.fromEntries(CANONICAL_CAPABILITY_TYPES.map(type => [type, "supported"])),
      read: async () => ({ context: { global: "Team handoff instructions" } }),
      write: async (doc, { artifactRoot }) => file.write(artifactRoot, doc.context.global, "codex"),
      confirm: async () => ({ target: "codex", status: "unconfirmed" }),
    }] });
  `);
  const init = "init --from ./provider --yes";
  jue(null, init + " --dry-run", root);
  assert.ok(!fs.existsSync(path.join(root, "jue.config.js")));
  jue(null, init, root);
  apply(null, "apply", root);
  assert.match(read(path.join(root, "handoff.md")), /Team handoff instructions/);
  assert.ok(!fs.existsSync(path.join(root, ".codex")));
}

function verifyExtension() {
  const root = path.join(tmp, "external-client");
  const output = path.join(root, "neutral.json");
  const configFile = path.join(root, "jue.config.js");
  const configure = extensions => put(configFile, "module.exports = " + JSON.stringify({
    extensions,
    capabilities: { badge: { type: "neutral/badge", source: "file:./source" } },
  }));
  configure(["neutral-extension"]);
  fs.symlinkSync(path.join(project, "node_modules"), path.join(root, "node_modules"), "dir");
  put(path.join(root, "source/badge.txt"), "sample");
  put(output, '{"keep":true}');
  const command = "apply --adapter fixture";
  jue(null, command + " --dry-run", root);
  jue(null, command + " --dry-run --check", root, 3);
  jue(null, command + " --config=", root, 1);
  jue(null, command + " --adapter codex", root, 1);
  assert.equal(read(output), '{"keep":true}');
  jue(null, command, root);
  jue(null, command + " --check", root);
  jue(null, command + " --check --dry-run", root);
  assert.deepEqual(JSON.parse(read(output)), { keep: true, features: { neutral: { badge: "sample" } } });
  // An installed external type must not be silently treated as converged by
  // an existing Adapter that does not convert it. Check is strictly read-only.
  configure(["neutral-extension", "ai-jue-adapter-codex"]);
  put(path.join(root, "source/badge.txt"), "changed");
  const beforeCheck = fs.readdirSync(root).sort();
  const beforeOutput = read(output);
  const beforeConfig = read(configFile);
  for (const suffix of [" --check", " --check --dry-run"]) {
    jue(null, "apply --adapter codex" + suffix, root, 1, /neutral\/badge/);
    assert.deepEqual(fs.readdirSync(root).sort(), beforeCheck);
    assert.equal(read(output), beforeOutput);
    assert.equal(read(configFile), beforeConfig);
    assert.equal(read(path.join(root, "source/badge.txt")), "changed");
  }
  configure(["neutral-extension"]);
  put(path.join(root, "source/badge.txt"), "sample");
  jue(null, command + " --check", root);
  const inspect = "inspect --extension neutral-extension --adapter fixture --fixtures fixtures";
  put(path.join(root, "fixtures/valid/neutral.json"), read(output));
  assert.deepEqual(JSON.parse(jue(null, inspect, root)), [{ name: "valid", ok: true }]);
  put(path.join(root, "fixtures/invalid/neutral.json"), '{"features":{"neutral":{"badge":23}}}');
  put(path.join(root, "fixtures/unknown/neutral.json"), '{"features":{"neutral":{"other":"sample"}}}');
  assert.deepEqual(JSON.parse(jue(null, inspect, root, 2)), [
    { name: "invalid", ok: false }, { name: "unknown", ok: false }, { name: "valid", ok: true },
  ]);
  // Native values must survive direct conversion independently of the configured source.
  const direct = "apply --from fixture --adapter fixture";
  const native = read(output).replace("sample", "native");
  put(output, native);
  jue(null, direct + " --check", root);
  jue(null, direct, root);
  assert.equal(read(output), native);
  // Inspecting native input must not silently refresh the configured source's grant.
  jue(null, command, root, 1);
  assert.equal(read(output), native);
  for (const name of ["invalid", "unknown"]) {
    const input = read(path.join(root, "fixtures", name, "neutral.json"));
    put(output, input);
    jue(null, direct, root, 1);
    assert.equal(read(output), input);
  }
  // Both selected Adapters consume the same registered type from this installed package.
  configure(["neutral-extension#fixture", "neutral-extension#mirror"]);
  put(output, native);
  const mirror = path.join(root, "mirror.json");
  const copy = "apply --from fixture --adapter mirror";
  jue(null, copy + " --dry-run", root);
  assert.ok(!fs.existsSync(mirror));
  jue(null, copy, root);
  jue(null, copy + " --check", root);
  assert.equal(read(output), native);
  assert.deepEqual(JSON.parse(read(mirror)), { features: { neutral: { badge: "native" } } });
  console.log("External Extension apply, read-back and schema checks passed.");
}

// Verify a real registry baseline before installing candidate archives into the same project.
function verifyUpgrade(baselineNames, candidateNames, archives, from) {
  assert.match(from, /^\d+\.\d+\.\d+$/);
  const cwd = path.join(tmp, "upgrade");
  const upgradeHome = path.join(tmp, "upgrade-home");
  const upgradeEnv = {
    ...env, HOME: upgradeHome, USERPROFILE: upgradeHome,
    npm_config_userconfig: path.join(upgradeHome, ".npmrc"),
    npm_config_logs_dir: path.join(upgradeHome, "logs"),
    npm_config_cache: path.join(upgradeHome, ".npm"),
    npm_config_offline: "false",
  };
  const options = { ...installOptions, cwd, env: upgradeEnv };
  put(path.join(cwd, "package.json"), '{"private":true}');
  fs.mkdirSync(upgradeHome);
  const versionOf = name => JSON.parse(read(path.join(cwd, "node_modules", name, "package.json"))).version;
  for (const name of baselineNames) {
    const metadata = JSON.parse(execFileSync("npm", ["view", name, "dist-tags", "versions", "--json"],
      { ...options, stdio: "pipe", encoding: "utf8" }));
    const version = JSON.parse(read(path.join(docs, "..", name, "package.json"))).version;
    assert.equal(metadata["dist-tags"].latest, from, name + " registry baseline");
    assert.ok(Array.isArray(metadata.versions) && metadata.versions.includes(from), name + " baseline missing");
    assert.ok(!metadata.versions.includes(version), name + " candidate already published; reconcile instead");
    console.log("Registry preflight", name + "@" + from, "candidate absent");
  }
  const npmInstall = dependencies => execFileSync("npm", [
    "install", "-D", "--save-exact", "--ignore-scripts", "--no-fund", "--no-audit", ...dependencies,
  ], options);
  const cli = (...args) => execFileSync(process.execPath, [
    path.join(cwd, "node_modules/ai-jue/dist/cli.js"), ...args,
  ], { ...options, timeout: 30000, stdio: "pipe" });
  npmInstall(baselineNames.map(name => name + "@" + from));
  for (const name of baselineNames) assert.equal(versionOf(name), from, name);
  put(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify({
    extensions: ["ai-jue-adapter-claude"],
    skills: { review: { prompt: "Return the synthetic upgrade marker." } },
    mcp: { servers: { review: { command: "node", args: ["review.js"] } } },
  }));
  const neighbor = ".claude/skills/keep/SKILL.md";
  const managed = ".claude/skills/review/SKILL.md";
  const mcp = ".mcp.json";
  put(path.join(cwd, neighbor), "---\nname: keep\ndescription: Unmanaged marker\n---\nKeep this file.\n");
  put(path.join(cwd, mcp), '{"mcpServers":{"keep":{"command":"node","args":["keep.js"]}}}');
  const apply = ["apply", "--adapter", "claude"];
  cli(...apply);
  cli(...apply, "--check");
  const snapshots = new Map([neighbor, managed, mcp].map(file => [file, read(path.join(cwd, file))]));
  npmInstall(archives);
  execFileSync("npm", ["ci", "--ignore-scripts", "--no-fund", "--no-audit"], options);
  for (const name of candidateNames) {
    const expected = JSON.parse(read(path.join(docs, "..", name, "package.json"))).version;
    assert.equal(versionOf(name), expected, name);
    console.log(baselineNames.includes(name) ? "Verified upgrade" : "Verified new candidate", name, "->", expected);
  }
  cli(...apply, "--check");
  cli(...apply);
  cli(...apply, "--check");
  for (const [file, before] of snapshots) assert.equal(read(path.join(cwd, file)), before, file);
  const kit = require(path.join(cwd, "node_modules/ai-jue-core/testkit"));
  assert.equal(typeof kit.defineSharedConsumerSuite, "function");
  assert.equal(typeof kit.defineOutputLifecycleSuite, "function");
  console.log("Upgrade preserved managed Skill, unmanaged neighbor and named MCP services.");
}

async function verifyGuides() {
  fs.mkdirSync(home);
  const compose = path.join(tmp, "compose");
  const capture = path.join(tmp, "capture");
  const local = path.join(tmp, "local");
  const { consumerPackageNames } = require("./consumer-package-list");
  const composition = require("./adapter-bootstrap-composition.json");
  const baselineNames = consumerPackageNames(false, composition);
  const names = consumerPackageNames(candidate, composition);
  const dependencies = names.map(name => {
    const cwd = path.join(docs, "..", name);
    const {version} = JSON.parse(read(path.join(cwd, "package.json")));
    if (!candidate) return name + "@" + version;
    const [pkg] = Object.values(JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", tmp, "--json"], {cwd, env})));
    assert.equal(pkg.version, version);
    if (name === "ai-jue") assert.ok(pkg.files.some(f => f.path === "dist/cli.js"));
    if (name === "jue-preset-base") {
      assert.deepEqual(pkg.files.filter(f => f.path.endsWith("/SKILL.md")).map(f => f.path), ["skills/jue/SKILL.md"]);
    }
    return path.join(tmp, pkg.filename);
  });
  console.log(candidate ? "Candidate archives" : "Registry packages", names);
  if (upgradeFrom) verifyUpgrade(baselineNames, names, dependencies, upgradeFrom);
  for (const cwd of [project, capture, compose, local, other]) put(path.join(cwd, "package.json"), '{"private":true}');
  const team = path.join(tmp, "team/skills/review");
  put(path.join(tmp, "team/package.json"), '{"name":"jue-preset-team","private":true,"version":"1.0.0"}');
  if (candidate) {
    // Start with the exact registry dependency versions already verified by this checkout.
    // Remove all workspace links so the packages must come from the archives above.
    const { packages } = JSON.parse(read(path.resolve(docs, "../../package-lock.json")));
    const registry = Object.fromEntries(Object.entries(packages).filter(([key, entry]) =>
      key.startsWith("node_modules/") && !entry.link && !entry.dev));
    put(path.join(project, "package-lock.json"), JSON.stringify({lockfileVersion: 3, packages: {"": {}, ...registry}}));
  }
  // The frozen consumer must restore the preset's own file references from npm ci.
  const portable = path.join(tmp, "portable");
  put(path.join(portable, "package.json"), JSON.stringify({
    name: "jue-preset-portable", version: "1.0.0",
    ai: { capabilities: { evidence: { type: "rule", source: "file:./capabilities/evidence" } } },
  }));
  put(path.join(portable, "capabilities/evidence/prompt.md"), "Keep the bundled evidence marker.");
  install(...dependencies, "../team", packExtension(), packDirectory(portable));
  execFileSync("npm", ["ci", "--ignore-scripts", "--no-fund", "--no-audit"], installOptions);
  for (const name of names) {
    const installed = JSON.parse(read(path.join(project, "node_modules", name, "package.json")));
    const expected = JSON.parse(read(path.join(docs, "..", name, "package.json")));
    assert.equal(installed.name, name);
    assert.equal(installed.version, expected.version, name);
    console.log("Verified", name + "@" + installed.version);
  }
  if (candidate) {
    const refs = "jue-preset-base/skills/jue/references";
    const source = path.join(docs, "..", refs);
    const installed = path.join(project, "node_modules", refs);
    const files = fs.readdirSync(source).sort();
    assert.deepEqual(fs.readdirSync(installed).sort(), files);
    for (const file of files) assert.equal(read(path.join(installed, file)), read(path.join(source, file)), file);
  }
  // Exercise the installed SDK directly. CLI selection supplies an explicit kind.
  for (const name of names.filter(name => name.startsWith("ai-jue-adapter-"))) {
    const adapter = require(path.join(project, "node_modules", name)).default.adapters[0];
    const root = path.join(tmp, name);
    const skill = text => "---\nname: probe\ndescription: Scope check\n---\n" + text;
    const layout = adapter.metadata.skillRoots;
    for (const dir of ["", ".claude-plugin", ".codex-plugin"]) put(path.join(root, dir, "plugin.json"), "{}");
    put(path.join(root, "skills/probe/SKILL.md"), skill("Plugin"));
    put(path.join(root, layout.user, layout.categorized ? "general" : "", "probe/SKILL.md"), skill("User"));
    const doc = await adapter.read({ scope: "user", artifactRoot: root });
    assert.equal(doc.skills?.probe?.content, "User", name);
  }
  if (candidate && names.includes("ai-jue-adapter-grok")) {
    const cwd = path.join(project, "grok-archive");
    put(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify({
      extensions: ["ai-jue-adapter-grok"],
      skills: { probe: { name: "probe", description: "Archive check", prompt: "Synthetic Grok archive marker" } },
    }));
    const file = path.join(cwd, ".agents/skills/probe/SKILL.md");
    const privateSkill = path.join(cwd, ".grok/skills/keep/SKILL.md");
    put(privateSkill, "---\nname: keep\ndescription: Unmanaged marker\n---\nKeep.\n");
    const before = read(privateSkill);
    const command = "apply --adapter grok --scope project";
    jue(null, command + " --dry-run", cwd);
    assert.ok(!fs.existsSync(file));
    jue(null, command, cwd);
    jue(null, command + " --check", cwd);
    assert.ok(read(file).includes("Synthetic Grok archive marker"));
    assert.equal(read(privateSkill), before);
    assert.ok(!fs.existsSync(path.join(cwd, "AGENTS.md")));
    console.log("Verified installed Grok archive CLI projection (not native consumption).");
  }
  verifyExtension();
  verifyCapturedProvider();
  verifyTeamPreset();
  for (const cwd of [capture, compose, other]) fs.symlinkSync(path.join(project, "node_modules"), path.join(cwd, "node_modules"), "dir");
  const starter = path.join(tmp, "starter");
  const base = JSON.parse(read(path.join(project, "node_modules/jue-preset-base/package.json")));
  put(path.join(starter, "package.json"), JSON.stringify({private: true, devDependencies: {[base.name]: base.version}}));
  fs.symlinkSync(path.join(project, "node_modules"), path.join(starter, "node_modules"), "dir");
  jue(presets, "init --adapter claude --yes", starter);
  assert.deepEqual(require(path.join(starter, "jue.config.js")).extensions, ["ai-jue-adapter-claude"]);
  // Local files added after init must stay outside the default preset's scope.
  const localAgent = path.join(starter, ".claude/agents/keep.md");
  const localMcp = path.join(starter, ".mcp.json");
  const agentBody = "---\nname: keep\ndescription: Local agent marker\n---\nReturn the local agent marker.\n";
  const mcpBody = '{"mcpServers":{"keep":{"command":"node","args":["marker.js"]}}}\n';
  put(localAgent, agentBody);
  put(localMcp, mcpBody);
  apply(presets, "apply --adapter claude", starter);
  assert.equal(read(localAgent), agentBody);
  assert.equal(read(localMcp), mcpBody);
  assert.match(read(path.join(starter, ".claude/skills/jue/SKILL.md")), /name: jue/);
  // Exercise the published Adapter with a separate config source and output root.
  const assets = path.join(tmp, "asset-repo");
  const plugin = path.join(tmp, "jue-plugin");
  put(path.join(assets, "jue.config.js"), "module.exports = " + JSON.stringify({
    extensions: ["ai-jue-adapter-antigravity"],
    skills: { review: { name: "review", description: "Identify the installed Jue plugin skill.", prompt: "Return jue-plugin-marker." } },
    tools: { antigravity: { pluginManifest: { name: "my-jue-plugin", version: "0.1.0" } } },
  }));
  fs.symlinkSync(path.join(project, "node_modules"), path.join(assets, "node_modules"), "dir");
  fs.mkdirSync(plugin);
  const generate = "apply --adapter antigravity --config ../asset-repo --artifact plugin";
  for (const locale of ["", "en"]) {
    const page = read(path.join(docs, locale, "agents/antigravity.md"));
    assert.ok(page.includes('prompt: "Return jue-plugin-marker."'));
    for (const suffix of [" --dry-run", ""]) {
      assert.ok(page.split("\n").includes("../asset-repo/node_modules/.bin/jue " + generate + suffix));
    }
  }
  jue(null, generate + " --dry-run", plugin);
  assert.deepEqual(fs.readdirSync(plugin), []);
  jue(null, generate, plugin);
  jue(null, generate + " --check", plugin);
  const manifest = JSON.parse(read(path.join(plugin, "plugin.json")));
  assert.equal(manifest.name, "my-jue-plugin");
  assert.equal(manifest.version, "0.1.0");
  const pluginSkill = read(path.join(plugin, "skills/review/SKILL.md"));
  assert.match(pluginSkill, /name: review/);
  assert.match(pluginSkill, /^Return jue-plugin-marker\.$/m);
  assert.ok(!fs.existsSync(path.join(assets, "plugin.json")));
  // Each source must independently invalidate a previously clean Codex project.
  const governance = path.join(tmp, "governance");
  const governanceApply = "apply --adapter codex";
  const configure = (rule, prompt) => put(path.join(governance, "jue.config.js"),
    "module.exports=" + JSON.stringify({
      extensions: ["ai-jue-adapter-codex"],
      rules: { docs: { content: rule, globs: "docs/**" } },
      commands: { review: { prompt } },
    }));
  configure("First rule", "First command");
  fs.symlinkSync(path.join(project, "node_modules"), path.join(governance, "node_modules"), "dir");
  apply(null, governanceApply, governance);
  const ruleFile = path.join(governance, "AGENTS.md");
  const commandFile = path.join(governance, ".agents/skills/jue-command-review/SKILL.md");
  configure("Second rule", "First command");
  jue(null, governanceApply + " --check", governance, 3);
  assert.match(read(ruleFile), /First rule/);
  apply(null, governanceApply, governance);
  assert.match(read(ruleFile), /Second rule/);
  configure("Second rule", "Second command");
  jue(null, governanceApply + " --check", governance, 3);
  assert.match(read(commandFile), /First command/);
  apply(null, governanceApply, governance);
  assert.match(read(commandFile), /Second command/);
  put(commandFile, "Local edit");
  jue(null, governanceApply, governance, 1);
  assert.equal(read(commandFile), "Local edit");
  console.log("Codex rule drift, command drift and local edit protection passed.");

  const git = (...args) => execFileSync("git", ["-c", "core.hooksPath=" + os.devNull, ...args], { cwd: project, env });
  git("init", "-q");
  const projectConfig = path.join(project, "jue.config.js");
  put(projectConfig, 'module.exports={extensions:["ai-jue-adapter-codex"],presets:["portable"],context:{global:"Managed"},skills:{probe:{prompt:"First"}}}');
  put(path.join(project, "AGENTS.md"), "User instructions\n");
  git("add", "package.json", "package-lock.json", "AGENTS.md", "jue.config.js");
  git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "Inputs");
  const frozen = "apply --adapter codex --frozen";
  apply(null, frozen);
  assert.match(read(path.join(project, "AGENTS.md")), /Keep the bundled evidence marker/);
  const probe = path.join(project, ".agents/skills/probe/SKILL.md");
  const expected = read(probe);
  git("check-ignore", ".agents/skills/probe/SKILL.md");
  const exclusions = path.join(project, ".git/info/exclude");
  const excludeText = read(exclusions);
  put(path.join(project, ".agents/skills/probe/extra.md"), "New original");
  assert.match(git("ls-files", "--others", "--exclude-standard", "--", ".agents").toString(), /extra.md/);
  fs.unlinkSync(path.join(project, ".agents/skills/probe/extra.md"));
  assert.match(jue(null, "inspect --diagnostics"), /Ignored shared file/);
  jue(null, frozen);
  assert.equal(read(exclusions), excludeText);
  put(probe, "local edit");
  jue(null, frozen + " --check", project, 1);
  assert.equal(read(probe), "local edit");
  put(probe, expected);
  const original = read(path.join(project, "AGENTS.md"));
  put(path.join(project, "AGENTS.md"), original + "New user instructions");
  jue(null, frozen + " --check", project, 1);
  put(path.join(project, "AGENTS.md"), original);
  jue(null, frozen + " --check");
  // Direct conversion uses a separate source with the same installed packages.
  const directProject = path.join(tmp, "direct");
  fs.mkdirSync(directProject);
  fs.symlinkSync(path.join(project, "node_modules"), path.join(directProject, "node_modules"), "dir");
  // A source with no portable assets must not be mistaken for an up-to-date target.
  const instructions = path.join(tmp, "instructions");
  fs.mkdirSync(instructions);
  fs.symlinkSync(path.join(project, "node_modules"), path.join(instructions, "node_modules"), "dir");
  const direct = "apply --from claude --adapter codex";
  jue(null, direct + " --check", instructions, 1);
  put(path.join(instructions, "CLAUDE.md"), "Standalone project instructions");
  const capturePreview = jue(discover, "init --from claude --dry-run --yes", instructions);
  assert.match(capturePreview, /AGENTS\.md/);
  assert.ok(!fs.existsSync(path.join(instructions, "AGENTS.md")));
  apply(start, direct, instructions);
  assert.match(read(path.join(instructions, "AGENTS.md")), /Standalone project instructions/);

  const connector = {mcpServers: {sample: {command: "node", args: ["sample.js"]}}};
  put(path.join(instructions, ".mcp.json"), JSON.stringify(connector));
  const buddy = "apply --from claude --adapter workbuddy";
  apply(migration, buddy, instructions);
  assert.match(read(path.join(instructions, ".codebuddy/CODEBUDDY.md")), /Standalone project instructions/);
  const desktop = buddy + " --scope user --skip-unsupported";
  apply(migration, desktop, instructions);
  assert.deepEqual(JSON.parse(read(path.join(home, ".workbuddy/mcp.json"))), connector);

  // A user can add a server from one source without losing other registrations.
  const skillsOnly = path.join(tmp, "skills-only");
  put(path.join(skillsOnly, "jue.config.js"), "module.exports = " + JSON.stringify({
    extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
    skills: { review: { prompt: "Return jue-skill-only-marker." } },
  }));
  fs.symlinkSync(path.join(project, "node_modules"), path.join(skillsOnly, "node_modules"), "dir");
  const existingHooks = JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "echo synthetic" }] }] } });
  const originals = {
    ".claude/settings.json": existingHooks,
    ".codex/hooks.json": existingHooks,
    ".claude/commands/keep.md": "Command",
    ".claude/agents/keep.md": "Agent",
    ".claude/rules/keep.md": "Rule",
  };
  for (const [file, body] of Object.entries(originals)) put(path.join(skillsOnly, file), body);
  apply(null, "apply --adapter codex --adapter claude", skillsOnly);
  for (const [file, body] of Object.entries(originals)) assert.equal(read(path.join(skillsOnly, file)), body, file);
  assert.match(read(path.join(skillsOnly, ".claude/skills/review/SKILL.md")), /jue-skill-only-marker/);
  console.log("Skill-only apply preserved hooks and Claude Markdown files.");

  const mcpHome = path.join(tmp, "mcp-client");
  put(path.join(mcpHome, "jue.config.js"), "module.exports = " + JSON.stringify({
    extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
    mcp: { servers: connector.mcpServers },
  }));
  fs.symlinkSync(path.join(project, "node_modules"), path.join(mcpHome, "node_modules"), "dir");
  const claudeSettings = path.join(home, ".claude.json");
  const codexSettings = path.join(home, ".codex/config.toml");
  const keep = { command: "keep" };
  put(claudeSettings, JSON.stringify({ mcpServers: { keep } }));
  put(codexSettings, '[mcp_servers.keep]\ncommand = "keep"\n');
  const addServer = "apply --scope user --adapter codex --adapter claude";
  const settingsBefore = [read(claudeSettings), read(codexSettings)];
  jue(null, addServer + " --dry-run", mcpHome);
  assert.deepEqual([read(claudeSettings), read(codexSettings)], settingsBefore);
  jue(null, addServer, mcpHome);
  jue(null, addServer + " --check", mcpHome);
  assert.deepEqual(JSON.parse(read(claudeSettings)).mcpServers, { keep, ...connector.mcpServers });
  const paused = { command: "fixture", disabled: true };
  put(path.join(mcpHome, "jue.config.js"), "module.exports = " + JSON.stringify({
    extensions: ["ai-jue-adapter-codex"],
    mcp: { servers: { paused } },
  }));
  apply(null, "apply --scope user --adapter codex", mcpHome);
  const codexDir = path.join(project, "node_modules/ai-jue-adapter-codex");
  const toml = require(require.resolve("@iarna/toml", { paths: [codexDir] }));
  assert.deepEqual(toml.parse(read(codexSettings)).mcp_servers, {
    keep, ...connector.mcpServers, paused: { command: "fixture", enabled: false },
  });

  const categorized = path.join(tmp, "categorized");
  put(path.join(categorized, "skills/writing/sample/SKILL.md"), "Write a sample.");
  const attachment = "references/nested/check.md";
  put(path.join(categorized, "skills/writing/sample", attachment), "First");
  fs.symlinkSync(path.join(project, "node_modules"), path.join(categorized, "node_modules"), "dir");
  const flatten = "apply --from hermes --adapter workbuddy";
  apply(null, flatten, categorized);
  const projected = path.join(categorized, ".workbuddy/skills/sample", attachment);
  assert.equal(read(projected), "First");
  put(path.join(categorized, "skills/writing/sample", attachment), "Second");
  apply(null, flatten, categorized);
  assert.equal(read(projected), "Second");

  const source = path.join(directProject, ".claude/skills/review");
  const target = path.join(directProject, ".agents/skills/review");
  const captured = path.join(capture, ".agents/skills/review");
  const skill = start.split("```md\n")[1].split("\n```")[0];
  const marker = start.split("```text\n")[1].split("\n```")[0];
  const check = "references/check.md";
  const extra = "references/team.md";
  put(path.join(source, "SKILL.md"), skill);
  put(path.join(source, check), marker);
  jue(discover, "init --from claude --dry-run --yes", directProject);
  const preview = jue(start, direct + " --dry-run", directProject);
  for (const file of ["SKILL.md", check]) assert.ok(preview.includes(".agents/skills/review/" + file));
  assert.ok(!fs.existsSync(target));
  jue(start, direct + " --check", directProject, 3);
  jue(start, direct, directProject);
  jue(start, direct + " --check", directProject);
  assert.deepEqual(fs.readdirSync(path.dirname(target)), ["review"]);
  assert.equal(read(path.join(target, check)), marker);
  assert.ok(!fs.existsSync(path.join(directProject, ".ai")));
  assert.ok(!fs.existsSync(path.join(directProject, "ai.config.js")));

  fs.cpSync(source, path.join(capture, ".claude/skills/review"), { recursive: true });
  const extract = "init --from claude --skill review";
  jue(migration, extract + " --dry-run", capture);
  assert.ok(!fs.existsSync(captured));
  jue(migration, extract, capture);
  assert.equal(read(path.join(captured, check)), marker);
  put(path.join(capture, ".claude/skills/review", check), "competing edit");
  jue(migration, extract, capture, 1);
  assert.equal(read(path.join(captured, check)), marker);
  jue(migration, "apply --skill review --adapter codex --check", capture);

  // Check that updating the original refreshes only its projected attachment.
  const updatedMarker = marker + " v2";
  assert.ok(start.includes("`" + updatedMarker + "`"));
  const bodyBefore = read(path.join(target, "SKILL.md"));
  put(path.join(source, check), updatedMarker);
  const refresh = jue(start, direct + " --dry-run", directProject);
  assert.ok(refresh.includes(".agents/skills/review/" + check));
  assert.ok(!refresh.includes(".agents/skills/review/SKILL.md"));
  jue(start, direct + " --check", directProject, 3);
  assert.equal(read(path.join(target, check)), marker);
  jue(start, direct, directProject);
  jue(start, direct + " --check", directProject);
  assert.equal(read(path.join(source, check)), updatedMarker);
  assert.equal(read(path.join(target, check)), updatedMarker);
  assert.equal(read(path.join(target, "SKILL.md")), bodyBefore);
  console.log("Claude source update reached the Codex checklist without changing the skill body.");

  put(path.join(team, "SKILL.md"), skill.replace(/Read references.*/, "Team review"));
  put(path.join(team, extra), "team marker");
  const file = path.join(compose, "jue.config.js");
  const settings = { presets: ["base", "team"], extensions: names.slice(2, 4),
    skills: { review: { prompt: "Check tests. Read references/team.md." } } };
  assert.ok(presets.includes(settings.skills.review.prompt));
  put(file, "module.exports = " + JSON.stringify(settings));
  const codex = "apply --skill review --adapter codex";
  apply(presets, codex, compose);
  const output = path.join(compose, ".agents/skills/review");
  assert.match(read(path.join(output, "SKILL.md")), /Check tests/);
  assert.equal(read(path.join(output, extra)), "team marker");
  put(path.join(team, extra), "updated");
  const change = jue(presets, codex + " --dry-run", compose);
  assert.ok(change.includes(extra));
  apply(presets, codex, compose);
  assert.equal(read(path.join(output, extra)), "updated");

  apply(personal, "apply --skill review --adapter claude --scope user", capture);
  const list = "init --from claude --scope user";
  assert.ok(JSON.parse(jue(personal, list + " --dry-run", other)).includes("review"));
  const select = list + " --skill review";
  const plan = JSON.parse(jue(personal, select + " --dry-run", other));
  assert.deepEqual(plan.conflicts, []);
  assert.equal(plan.files.length, 2);
  jue(personal, select, other);
  assert.deepEqual(fs.readdirSync(path.join(other, ".agents/skills")), ["review"]);
  assert.equal(read(path.join(other, ".agents/skills/review", check)), marker);
  assert.equal(read(path.join(home, ".claude/skills/review", check)), marker);
  apply(personal, "apply --skill review --adapter claude --scope project", other);
  assert.equal(read(path.join(other, ".claude/skills/review", check)), marker);
  // Inventory counts physical locations. Native clients may expose fewer entries.
  const quickstarts = guide("agent-quickstarts");
  const inventory = () => JSON.parse(jue(quickstarts, "inspect --assets --adapter codex", other))
    .skills.find(skill => skill.name === "shared-check");
  const shared = ".agents/skills/shared-check/SKILL.md";
  const body = "---\nname: shared-check\ndescription: Shared check\n---\nReturn the shared skill marker.";
  put(path.join(other, shared), body);
  assert.equal(inventory().sameName, false);
  put(path.join(home, shared), body);
  const item = inventory();
  assert.equal(item.sameName, true);
  assert.deepEqual(item.locations.sort(), [".agents/skills", "~/.agents/skills"]);
  for (const root of [home, other]) assert.equal(read(path.join(root, shared)), body);
  console.log("Identical user and project skills reported without edits.");
  // The explicit source resolves team dependencies from its own project.
  put(path.join(project, "jue.config.js"), 'module.exports={presets:["team"],extensions:["ai-jue-adapter-claude"]}');
  apply(config, "apply --config ../project --adapter claude", local);
  assert.equal(read(path.join(local, ".claude/skills/review", extra)), "updated");
  if (candidate && process.platform !== "win32") {
    const runtime = path.join(tmp, "custom runtime");
    const app = path.join(runtime, "runtime", JSON.parse(read(path.join(project, "node_modules/jue-preset-base/package.json"))).version);
    put(path.join(runtime, "device.key"), require("node:crypto").randomBytes(32).toString("hex"));
    fs.mkdirSync(app, {recursive: true});
    fs.renameSync(path.join(project, "node_modules"), path.join(app, "node_modules"));
    const installer = path.join(docs, "public/install.sh");
    const install = agent => execFileSync("bash", [installer, agent],
      {cwd: local, env: {...env, JUE_HOME: runtime}, stdio: "pipe"});
    install("grok");
    const starter = path.join(home, ".agents/skills/jue/SKILL.md");
    const before = fs.statSync(starter).mtimeMs;
    install("codex");
    assert.equal(fs.statSync(starter).mtimeMs, before);
    assert.equal(read(path.join(home, ".bashrc")).trim().split("\n").length, 1);
    execFileSync(path.join(runtime, "bin/jue"), ["apply", "--base-skills", "--scope", "user", "--adapter", "codex", "--check"], {cwd: other, env});
  }
  console.log("Direct conversion, capture, conflict, composition, refresh and reuse passed.");
}

verifyGuides().finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
