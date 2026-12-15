// Exercises two isolated CLI consumers against a local Git remote without a credential or network dependency.
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jue-personal-smoke-"));
const cli = path.resolve(__dirname, "../packages/ai-jue/dist/cli.js");
const source = path.join(tmp, "source"),
  remote = path.join(tmp, "assets.git");
const a = path.join(tmp, "device A"),
  b = path.join(tmp, "device B");
const work = path.join(tmp, "unrelated workspace");
function put(root, name, value) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
}
function get(root, name) {
  return fs.readFileSync(path.join(root, name), "utf8");
}
const env = {
  ...process.env,
  GIT_CONFIG_COUNT: "2",
  GIT_CONFIG_KEY_0: "core.autocrlf",
  GIT_CONFIG_VALUE_0: "false",
  GIT_CONFIG_KEY_1: "commit.gpgSign",
  GIT_CONFIG_VALUE_1: "false",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
  npm_config_offline: "true",
};
function git(...args) {
  return execFileSync("git", args, {
    cwd: source,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
function run(home, args, success = true, cwd = work) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd,
    env: { ...env, HOME: home, USERPROFILE: home },
    encoding: "utf8",
  });
  const output = r.stdout + r.stderr;
  if ((r.status === 0) !== success)
    throw Error(
      args.join(" ") +
        "\n" +
        output.split("cli.js apply")[0] +
        output.match(/Error: [^\n]+/g),
    );
  return output;
}
const doc = (body) =>
  "---\nname: review\ndescription: Review fixture\n---\n" + body + "\n";
const skill = ".claude/skills/review/SKILL.md",
  canonical = ".ai/skills/review/SKILL.md";
try {
  for (const dir of [source, a, b, work]) fs.mkdirSync(dir);
  git("init", "-b", "main");
  git("init", "--bare", "-b", "main", remote);
  git("remote", "add", "origin", remote);
  const deps = {};
  for (const name of [
    "ai-jue-adapter-claude",
    "ai-jue-adapter-codex",
    "jue-preset-neutral",
  ]) {
    deps[name] = "file:./vendor/" + name;
    put(
      source,
      "vendor/" + name + "/package.json",
      JSON.stringify({
        name,
        version: "1.0.0",
        main: "index.js",
        ...(name.startsWith("ai-jue-adapter")
          ? { peerDependencies: { "ai-jue-core": "^2.3.0" } }
          : {}),
      }),
    );
    if (name.startsWith("ai-jue-adapter"))
      put(
        source,
        "vendor/" + name + "/index.js",
        "module.exports = require(" +
          JSON.stringify(require.resolve(name)) +
          ");\n",
      );
  }
  deps["ai-jue-core"] = "file:./vendor/core";
  put(
    source,
    "vendor/core/package.json",
    JSON.stringify({ name: "ai-jue-core", version: "2.3.0" }),
  );
  put(
    source,
    "package.json",
    JSON.stringify({
      name: "assets",
      version: "1.0.0",
      private: true,
      dependencies: deps,
    }),
  );
  put(source, ".gitignore", "node_modules/\n");
  execFileSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    [
      "install",
      "--package-lock-only",
      "--ignore-scripts",
      "--offline",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: source, env, stdio: "pipe", shell: process.platform === "win32" },
  );
  put(
    source,
    "ai.config.js",
    'module.exports={preset:"neutral",extensions:["ai-jue-adapter-claude","ai-jue-adapter-codex"],targets:{claude:{artifact:"project"},codex:{artifact:"project"}}};',
  );
  put(source, canonical, doc("version one"));
  put(source, ".ai/skills/review/references/check.md", "test marker");
  git("add", ".");
  git("commit", "-m", "initial");
  git("push", "origin", "main");
  const first = git("rev-parse", "HEAD");
  // Start with a project skill and promote it to the first device before binding.
  const project = path.join(tmp, "project");
  git("clone", remote, project);
  execFileSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["ci", "--offline", "--ignore-scripts", "--no-audit", "--no-fund"],
    { cwd: project, env, stdio: "pipe", shell: process.platform === "win32" },
  );
  const apply = ["apply", "--adapter", "claude", "--scope"];
  run(a, [...apply, "user", "--dry-run"], true, project);
  assert.ok(!fs.existsSync(path.join(a, skill)));
  run(a, [...apply, "user"], true, project);
  assert.match(get(a, skill), /version one/);
  assert.equal(
    get(a, ".claude/skills/review/references/check.md"),
    "test marker",
  );
  for (const home of [a, b]) {
    put(home, ".claude/skills/private/SKILL.md", "private");
    run(home, [
      "init",
      "--sync-repo",
      remote,
      "--adapter",
      "claude",
      "--adapter",
      "codex",
    ]);
    assert.match(
      run(home, ["apply", "--sync", "--dry-run"], false),
      new RegExp(first),
    );
    run(home, ["apply", "--sync", "--trust-revision", first, "--dry-run"]);
    assert.equal(fs.existsSync(path.join(home, skill)), home === a);
    run(home, ["apply", "--sync", "--trust-revision", first]);
    assert.match(get(home, skill), /version one/);
    assert.equal(
      get(home, ".agents/skills/review/references/check.md"),
      "test marker",
    );
    assert.equal(get(home, ".claude/skills/private/SKILL.md"), "private");
    assert.match(run(home, ["apply", "--sync"]), /"files":\[\]/);
  }
  // A system scheduler inherits the login profile, which can differ from the
  // directory that enabled sync. Only the bound profile may receive the update.
  const receiver = path.join(path.dirname(cli), "personal-sync/receive.js");
  const inherited = { ...env, HOME: a, USERPROFILE: a };
  const other = get(a, ".ai-jue/sync/device.json");
  assert.notEqual(spawnSync(process.execPath, [receiver], { env: inherited }).status, 0);
  const receipt = spawnSync(process.execPath, [receiver, b], {
    cwd: work, env: inherited, encoding: "utf8",
  });
  assert.equal(receipt.status, 0, receipt.stderr);
  assert.equal(get(a, ".ai-jue/sync/device.json"), other);
  assert.match(receipt.stdout, /"files":\[\]/);
  if (process.argv.includes("--timeout")) {
    const checkout = path.join(b, ".ai-jue/sync/checkout");
    put(b, "stall.cjs", "setInterval(() => {}, 1000)");
    const quote = (s) =>
      "'" + s.replaceAll("\\", "/").replaceAll("'", "'\\''") + "'";
    git(
      "-C",
      checkout,
      "config",
      "remote.origin.uploadpack",
      quote(process.execPath) + " " + quote(path.join(b, "stall.cjs")),
    );
    assert.match(run(b, ["apply", "--sync"], false), /Git fetch timed out/);
    const state = JSON.parse(run(b, ["inspect", "--sync", "--diagnostics"]));
    assert.match(state.status, /Git fetch timed out/);
    assert.equal(state.version, first);
    assert.match(get(b, skill), /version one/);
    git("-C", checkout, "config", "--unset", "remote.origin.uploadpack");
    assert.match(run(b, ["apply", "--sync"]), /"files":\[\]/);
  }
  if (process.argv.includes("--native"))
    execFileSync(
      process.execPath,
      [path.join(__dirname, "verify-personal-skill.js")],
      { cwd: work, env: { ...env, HOME: b, USERPROFILE: b }, stdio: "inherit" },
    );
  // Exercise the same commands as a second, configured project receiving a user skill.
  fs.rmSync(path.join(project, ".ai/skills/review"), { recursive: true });
  const capture = [
    "init",
    "--from",
    "claude",
    "--scope",
    "user",
    "--skill",
    "review",
  ];
  run(b, capture, true, project);
  run(b, capture, true, project);
  run(b, [...apply, "project"], true, project);
  assert.match(get(project, skill), /version one/);
  assert.equal(
    get(project, ".claude/skills/review/references/check.md"),
    "test marker",
  );
  assert.match(get(b, skill), /version one/);
  put(a, skill, doc("version two"));
  assert.match(run(a, ["apply", "--sync"]), /"pending":\["claude\/review"\]/);
  run(a, ["apply", "--sync", "--publish", "claude/review"]);
  put(b, skill, doc("offline edit"));
  assert.match(run(b, ["apply", "--sync"], false), /Conflict: claude\/review/);
  assert.match(get(b, skill), /offline edit/);
  const comparison = JSON.parse(
    run(b, ["apply", "--sync", "--compare", "claude/review"]),
  );
  assert.ok(comparison.pairs.some((p) => p.file === "SKILL.md"));
  run(b, [
    "apply",
    "--sync",
    "--accept-remote",
    "claude/review",
    "--trust-revision",
    comparison.version,
  ]);
  assert.match(get(b, skill), /version two/);
  run(b, [
    "apply",
    "--sync",
    "--restore",
    "claude/review",
    "--revision",
    first,
  ]);
  run(b, ["apply", "--sync"]);
  assert.match(get(b, skill), /version one/);
  put(a, ".claude/skills/collected/SKILL.md", doc("selected"));
  put(a, ".claude/skills/collected/assets/data.bin", Buffer.from([0, 255, 0]));
  run(
    a,
    ["init", "--from", "claude", "--scope", "user", "--skill", "collected"],
    true,
    work,
  );
  assert.deepEqual(
    fs.readFileSync(path.join(work, ".ai/skills/collected/assets/data.bin")),
    Buffer.from([0, 255, 0]),
  );
  assert.ok(!fs.existsSync(path.join(work, ".ai/skills/private")));
  put(work, ".ai/skills/collected/assets/extra.txt", "owned by the asset repo");
  const collect = [
    "init",
    "--from",
    "claude",
    "--scope",
    "user",
    "--skill",
    "collected",
  ];
  const preview = JSON.parse(run(a, [...collect, "--dry-run"], true, work));
  assert.ok(preview.conflicts.includes("skills/collected/assets/extra.txt"));
  run(a, collect, false, work);
  assert.equal(
    get(work, ".ai/skills/collected/assets/extra.txt"),
    "owned by the asset repo",
  );
  git("pull", "--ff-only", "origin", "main");
  put(
    source,
    canonical,
    doc("version one").replace(
      "name: review",
      "name: review\nallowed-tools: [Read]",
    ),
  );
  git("add", ".");
  git("commit", "-m", "tool permission");
  git("push", "origin", "main");
  assert.match(
    run(b, ["apply", "--sync"], false),
    new RegExp(git("rev-parse", "HEAD")),
  );
  assert.ok(!get(b, skill).includes("allowed-tools"));
  put(source, canonical, doc("version one"));
  put(source, ".ai/skills/review/scripts/check.js", "// requires review\n");
  git("add", ".");
  git("commit", "-m", "script");
  git("push", "origin", "main");
  const executable = git("rev-parse", "HEAD");
  assert.match(run(b, ["apply", "--sync"], false), new RegExp(executable));
  assert.ok(
    !fs.existsSync(path.join(b, ".claude/skills/review/scripts/check.js")),
  );
  run(b, ["apply", "--sync", "--trust-revision", executable]);
  assert.ok(
    fs.existsSync(path.join(b, ".claude/skills/review/scripts/check.js")),
  );
  run(b, ["apply", "--sync", "--undo"]);
  assert.ok(
    !fs.existsSync(path.join(b, ".claude/skills/review/scripts/check.js")),
  );
  assert.match(run(b, ["inspect", "--sync", "--history"]), new RegExp(first));
  put(a, ".claude/skills/collected/.env", "fixture placeholder");
  assert.match(
    run(
      a,
      ["init", "--from", "claude", "--scope", "user", "--skill", "collected"],
      false,
      work,
    ),
    /Excluded machine-local/,
  );
  put(
    source,
    "ai.config.js",
    'module.exports={preset:"neutral",extensions:["ai-jue-adapter-claude","ai-jue-adapter-codex"],capabilities:{external:{source:"file:./vendor/external",type:"skill"}}};',
  );
  put(source, "vendor/external/SKILL.md", doc("requires a lock"));
  git("add", ".");
  git("commit", "-m", "unlocked source");
  git("push", "origin", "main");
  const invalid = git("rev-parse", "HEAD");
  assert.match(
    run(b, ["apply", "--sync", "--trust-revision", invalid], false),
    /Frozen skill generation failed/,
  );
  assert.match(get(b, skill), /version one/);
  assert.ok(!fs.existsSync(path.join(b, ".claude/skills/external/SKILL.md")));
  run(b, ["apply", "--sync", "--disconnect"]);
  assert.match(run(b, ["inspect", "--sync"]), /disconnected/);
  assert.match(get(b, skill), /version one/);
  console.log(
    "Personal sync: two homes, Git receive/publish, conflict resolution, restore, selective capture and disconnect passed.",
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
