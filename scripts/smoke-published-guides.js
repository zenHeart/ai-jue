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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jue-guides-"));
const home = path.join(tmp, "home");
const project = path.join(tmp, "project");
const other = path.join(tmp, "other");
const env = {
  PATH: process.env.PATH,
  HOME: home,
  USERPROFILE: home,
  npm_config_registry: "https://registry.npmjs.org",
  npm_config_userconfig: path.join(home, ".npmrc"),
  npm_config_cache: process.env.npm_config_cache || path.join(home, ".npm"),
};

function install(...dependencies) {
  execFileSync("npm", ["install", "-D", "--ignore-scripts", "--no-fund", "--no-audit", ...dependencies],
    { cwd: project, env, stdio: "inherit" });
}

function jue(page, command, cwd = project, expected = 0) {
  if (page) assert.ok(page.split("\n").includes("npx jue " + command), command);
  const bin = path.join(project, "node_modules/ai-jue/dist/cli.js");
  const result = spawnSync(process.execPath, [bin, ...command.split(" ")], {
    cwd, env, encoding: "utf8", timeout: 30000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, command + "\n" + result.stdout + result.stderr);
  return result.stdout.trim();
}

function apply(page, command, cwd = project) {
  jue(page, command + " --dry-run", cwd);
  jue(page, command, cwd);
  jue(page, command + " --check", cwd);
}

try {
  fs.mkdirSync(home);
  for (const cwd of [project, other]) put(path.join(cwd, "package.json"), '{"private":true}');
  const cli = process.env.JUE_CLI_VERSION || "2.6.0";
  const base = process.env.JUE_BASE_VERSION || "1.3.1";
  console.log("Published guides", { cli, base });
  install("ai-jue@" + cli, "ai-jue-adapter-claude@2.3.0", "ai-jue-adapter-codex@0.6.0");
  const source = path.join(project, ".claude/skills/review");
  const target = path.join(project, ".agents/skills/review");
  const captured = path.join(project, ".ai/skills/review");
  const skill = start.split("```md\n")[1].split("\n```")[0];
  const marker = start.split("```text\n")[1].split("\n```")[0];
  const check = "references/check.md";
  const extra = "references/team.md";
  put(path.join(source, "SKILL.md"), skill);
  put(path.join(source, check), marker);
  jue(discover, "init --from claude --dry-run --yes");
  const direct = "apply --from claude --adapter codex";
  const preview = jue(start, direct + " --dry-run");
  for (const file of ["SKILL.md", check]) assert.ok(preview.includes(".agents/skills/review/" + file));
  assert.ok(!fs.existsSync(target));
  jue(start, direct + " --check", project, 3);
  jue(start, direct);
  jue(start, direct + " --check");
  assert.deepEqual(fs.readdirSync(path.dirname(target)), ["review"]);
  assert.equal(read(path.join(target, check)), marker);
  assert.ok(!fs.existsSync(path.join(project, ".ai")));
  assert.ok(!fs.existsSync(path.join(project, "ai.config.js")));

  install("jue-preset-base@" + base);
  jue(migration, "init --from claude --dry-run --yes");
  assert.ok(!fs.existsSync(captured));
  const extract = "init --from claude --adapter codex --yes";
  jue(migration, extract);
  assert.equal(read(path.join(captured, check)), marker);
  put(path.join(source, check), "competing edit");
  jue(migration, extract, project, 1);
  assert.equal(read(path.join(captured, check)), marker);
  put(path.join(source, check), marker);
  const codex = "apply --adapter codex";
  apply(migration, codex);
  for (const name of ["ai-jue", "jue-extract", "jue-sync-local", "jue-sync-remote"]) {
    assert.ok(fs.existsSync(path.join(target, "..", name, "SKILL.md")));
  }
  const team = path.join(tmp, "team/skills/review");
  put(path.join(tmp, "team/package.json"), '{"name":"jue-preset-team","private":true,"version":"1.0.0"}');
  put(path.join(team, "SKILL.md"), skill.replace(/Read references.*/, "Team review"));
  put(path.join(team, check), "team default");
  put(path.join(team, extra), "team marker");
  install("../team");
  const file = path.join(project, "ai.config.js");
  put(file, read(file).replace('["base"]', '["base", "team"]'));
  apply(presets, codex);
  assert.match(read(path.join(target, "SKILL.md")), /Read references\/check.md/);
  assert.equal(read(path.join(target, check)), marker);
  assert.equal(read(path.join(target, extra)), "team marker");
  put(path.join(team, extra), "updated");
  const change = jue(presets, codex + " --dry-run");
  assert.match(change, /1 change\(s\)/);
  assert.ok(change.includes(extra));
  apply(presets, codex);
  assert.equal(read(path.join(target, extra)), "updated");

  apply(personal, "apply --adapter claude --scope user");
  const list = "init --from claude --scope user";
  assert.ok(JSON.parse(jue(personal, list + " --dry-run", other)).includes("review"));
  const select = list + " --skill review";
  const plan = JSON.parse(jue(personal, select + " --dry-run", other));
  assert.deepEqual(plan.conflicts, []);
  assert.equal(plan.files.length, 3);
  jue(personal, select, other);
  assert.deepEqual(fs.readdirSync(path.join(other, ".ai/skills")), ["review"]);
  assert.equal(read(path.join(other, ".ai/skills/review", check)), marker);
  assert.equal(read(path.join(home, ".claude/skills/review", check)), marker);
  const local = path.join(tmp, "local");
  put(path.join(local, "package.json"), '{"private":true}');
  apply(config, "apply --config ../project --adapter claude", local);
  assert.equal(read(path.join(local, ".claude/skills/review", extra)), "updated");
  // A newly captured project still needs a configuration and installed dependencies.
  fs.symlinkSync(path.join(project, "node_modules"), path.join(other, "node_modules"), "dir");
  jue(presets, "init --adapter claude --yes", other);
  apply(personal, "apply --adapter claude --scope project", other);
  assert.equal(read(path.join(other, ".claude/skills/review", check)), marker);
  console.log("Direct conversion, capture, conflict, composition, refresh and reuse passed.");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
