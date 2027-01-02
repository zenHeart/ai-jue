const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repo = path.resolve(__dirname, "..");
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-packed-extension-")));
const home = path.join(root, "home");
const archives = path.join(root, "archives");
const project = path.join(root, "project");
for (const dir of [home, archives, project]) fs.mkdirSync(dir);
const userConfig = path.join(home, "user.npmrc");
const globalConfig = path.join(home, "global.npmrc");
for (const file of [userConfig, globalConfig]) fs.writeFileSync(file, "");
const env = {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
  HOME: home, USERPROFILE: home, TMPDIR: root, TEMP: root, TMP: root,
  AI_JUE_LANG: "en", AI_JUE_DISABLE_AUTO_INSTALL: "1",
  npm_config_userconfig: userConfig, npm_config_globalconfig: globalConfig,
  npm_config_cache: path.join(home, "cache"),
  npm_config_registry: "https://registry.npmjs.org",
  npm_config_fetch_retries: "0", npm_config_fetch_timeout: "30000",
  npm_config_ignore_scripts: "true",
};
let step = 0;
function run(command, args, cwd, expected = 0, shell = false) {
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 180000, shell });
  const log = path.join(root, String(++step).padStart(2, "0") + ".log");
  fs.writeFileSync(log, (result.stdout || "") + (result.stderr || "") + (result.error || ""));
  assert.equal(result.status, expected, "Unexpected exit; see " + log);
  return (result.stdout || "") + (result.stderr || "");
}
const npm = (args, cwd) => {
  if (process.env.npm_execpath) return run(process.execPath, [process.env.npm_execpath, ...args], cwd);
  return run(process.platform === "win32" ? "npm.cmd" : "npm", args, cwd, 0, process.platform === "win32");
};
const write = (name, value) => {
  const file = path.join(project, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
};
const read = name => fs.readFileSync(path.join(project, name));
const exists = name => fs.existsSync(path.join(project, name));
const move = (name, saved) => fs.renameSync(path.join(project, name), path.join(root, saved));

console.log("Evidence:", root);
for (const name of ["ai-jue-core", "ai-jue", "ai-jue-adapter-codex"]) {
  assert.ok(fs.existsSync(path.join(repo, "packages", name, "dist")), "Build CLI and Core first");
  npm(["pack", "--ignore-scripts", path.join(repo, "packages", name)], archives);
}
npm(["pack", "--ignore-scripts", path.join(__dirname, "fixtures", "packed-extension")], archives);
const tarballs = fs.readdirSync(archives).filter(name => name.endsWith(".tgz"));
assert.equal(tarballs.length, 4);
write("package.json", JSON.stringify({ name: "external-replay-fixture", version: "1.0.0", private: true }));
npm(["install", "--save-exact", "--ignore-scripts", "--no-audit", "--no-fund",
  ...tarballs.map(name => "../archives/" + name)], project);
const cli = path.join(project, "node_modules", "ai-jue", "dist", "cli.js");
const apply = (args, expected = 0) => run(process.execPath, [cli, "apply", ...args], project, expected);
const original = Buffer.from("external packed host roundtrip\n");
write("jue.config.js", 'module.exports = { extensions: ["@fixture/packed-extension"] };\n');
write("source.badge", original);
function convert(from, to, output) {
  const args = ["--from", from, "--adapter", to];
  apply([...args, "--dry-run"]);
  assert.ok(!exists(output));
  apply(args);
  assert.deepEqual(read(output), original);
  apply([...args, "--check"]);
}
convert("packed-source", "packed-destination", "destination.badge");
move("source.badge", "original.badge");
convert("packed-destination", "packed-source", "source.badge");
console.log("Packed Host external roundtrip: PASS");
write(".agents/extensions.json", JSON.stringify({ neutral: { badge: "committed external replay" } }));
write(".gitignore", "node_modules/\n*.badge\n");
const target = ["--adapter", "packed-destination"];
apply([...target, "--dry-run"]);
apply(target);
const output = read("destination.badge");
assert.equal(output.toString(), "committed external replay");
const inputs = [".gitignore", "package.json", "package-lock.json", "jue.config.js", ".agents/extensions.json"];
const git = args => run("git", args, project);
git(["init", "-q"]);
git(["add", ...inputs]);
git(["-c", "core.hooksPath=" + path.join(root, "no-hooks"), "-c", "user.name=Fixture",
  "-c", "user.email=fixture@example.invalid", "commit", "-qm", "synthetic frozen inputs"]);
const lock = read("package-lock.json");
npm(["ci", "--offline", "--ignore-scripts", "--no-audit", "--no-fund"], project);
move("destination.badge", "canonical-before-replay.badge");
const frozen = [...target, "--frozen"];
apply([...frozen, "--dry-run"]);
assert.ok(!exists("destination.badge"));
apply(frozen);
assert.deepEqual(read("destination.badge"), output);
apply([...frozen, "--check"]);
assert.deepEqual(read("package-lock.json"), lock);
git(["diff", "--exit-code", "HEAD", "--", ...inputs]);
console.log("Committed npm lock replay: PASS");
// Both providers are installed, but only the explicitly selected package may run.
assert.ok(exists("node_modules/ai-jue-adapter-codex/package.json"));
const replacement = ["--adapter", "codex"];
apply([...replacement, "--dry-run"]);
assert.ok(!exists("replacement.badge"));
apply(replacement);
assert.deepEqual(read("replacement.badge"), output);
apply([...replacement, "--check"]);
assert.ok(!exists("AGENTS.md"));
assert.ok(!exists(".codex"));
const replacementBytes = read("replacement.badge");
const config = read("jue.config.js");
function assertReplacementUnchanged(before) {
  assert.deepEqual(read("replacement.badge"), replacementBytes);
  assert.deepEqual(read("destination.badge"), output);
  assert.deepEqual(read("package-lock.json"), lock);
  assert.deepEqual(read("jue.config.js"), before);
  assert.ok(!exists("AGENTS.md"));
  assert.ok(!exists(".codex"));
}
function select(extensions) {
  write("jue.config.js", "module.exports = " + JSON.stringify({ extensions }));
  return read("jue.config.js");
}
const official = "ai-jue-adapter-codex";
const thirdParty = "@fixture/packed-extension";
let before = select([official, thirdParty]);
assert.match(apply([...replacement, "--check"]), /adapter conflict:.*codex.*packed-extension.*ai-jue-adapter-codex/i);
assert.match(apply(["--adapter", official], 1), /shadowed/i);
assertReplacementUnchanged(before);
before = select([thirdParty, official]);
assert.match(apply(["--adapter", thirdParty + "#codex"], 1), /shadowed/i);
assertReplacementUnchanged(before);
before = select([]);
assert.match(apply(replacement, 1), /not registered by a trusted Extension/i);
assertReplacementUnchanged(before);
write("jue.config.js", config);
move("node_modules/" + official, "removed-official");
assert.ok(!exists("node_modules/" + official));
apply([...replacement, "--check"]);
assertReplacementUnchanged(config);
fs.renameSync(path.join(root, "removed-official"), path.join(project, "node_modules", official));
console.log("Packed official replacement, ordered precedence and denied selections: PASS");
const manifest = "node_modules/@fixture/packed-extension/package.json";
const installed = JSON.parse(read(manifest));
installed.version = "1.0.1";
write(manifest, JSON.stringify(installed));
assert.match(apply(frozen, 1), /Frozen npm dependency mismatch/);
assert.deepEqual(read("destination.badge"), output);
assert.deepEqual(read("package-lock.json"), lock);
console.log("Installed version mismatch rejected, no target or lock change: PASS");
