// Exercises three isolated CLI consumers against a local Git remote without a credential or network dependency.
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-personal-smoke-")));
const cli = path.resolve(__dirname, "../packages/ai-jue/dist/cli.js");
const source = path.join(tmp, "source"),
  remote = path.join(tmp, "assets.git");
const a = path.join(tmp, "device A"),
  b = path.join(tmp, "device B"),
  c = path.join(tmp, "device C");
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
  JUE_HOME: undefined,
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
// Intercept registration only. The installed receiver, lock, signed state, Git
// transfer and both target directories are real. Never install a host job in CI.
function checkScheduledReceive(home, receiver) {
  const registration = path.join(tmp, "registration.json");
  const hook = path.join(tmp, "scheduler.cjs");
  put(tmp, "scheduler.cjs", `
    const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
    const scheduler = require(${JSON.stringify(path.join(path.dirname(receiver), "schedule.js"))});
    scheduler.schedule = (enable, receiver, stateDir, job) => {
      const user = os.userInfo();
      const identity = Buffer.from(JSON.stringify([user.uid, user.username])).toString("base64url");
      fs.writeFileSync(${JSON.stringify(registration)}, JSON.stringify([receiver, os.homedir(), path.dirname(stateDir), identity, job]));
    };
  `);
  function toggle(mode) {
    execFileSync(process.execPath, ["--require", hook, cli, "apply", "--sync", "--automatic", mode],
      { cwd: work, env: { ...env, HOME: home, USERPROFILE: home }, stdio: "pipe" });
    return JSON.parse(fs.readFileSync(registration, "utf8"));
  }
  const registrationArgs = toggle("on");
  const activate = args => spawnSync(process.execPath, args, {
    cwd: work, env: { ...env, HOME: a, USERPROFILE: a }, encoding: "utf8", timeout: 30000,
  });
  assert.equal(registrationArgs[0], receiver);
  const file = "skills/review/references/check.md";
  const marker = require("node:crypto").randomUUID();
  put(source, ".agents/" + file, marker);
  git("add", ".");
  git("commit", "-m", "scheduled reference");
  git("push", "origin", "main");
  // A live owner releases the registration lock while the receiver waits.
  const lock = path.join(home, ".ai-jue/sync/active");
  const owner = path.join(lock, process.pid + "-a");
  fs.mkdirSync(lock);
  fs.writeFileSync(owner, "");
  const release = require("node:child_process").spawn(process.execPath, [
    "-e", "setTimeout(() => {const fs=require('fs');fs.unlinkSync(process.argv[1]);fs.rmdirSync(process.argv[2])}, 1000)",
    owner, lock,
  ], { stdio: "ignore" });
  const result = activate(registrationArgs);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(release.pid);
  for (const root of [".agents/", ".claude/"]) assert.equal(get(home, root + file), marker);
  assert.notEqual(get(a, ".agents/" + file), marker);
  const wrongAccount = [...registrationArgs];
  wrongAccount[3] = Buffer.from("other-account").toString("base64url");
  assert.match(activate(wrongAccount).stderr, /account or runtime mismatch/);
  assert.deepEqual(toggle("off"), registrationArgs);
  assert.match(activate(registrationArgs).stderr, /disabled or this job has expired/);
  const replacement = toggle("on");
  assert.notDeepEqual(replacement, registrationArgs);
  assert.match(activate(registrationArgs).stderr, /disabled or this job has expired/);
  assert.deepEqual(toggle("off"), replacement);
  console.log("Simulated registration: receiver waited for the lock, updated both references and rejected expired jobs.");
}

const doc = (body) =>
  "---\nname: review\ndescription: Review fixture\n---\n" + body + "\n";
const skill = ".claude/skills/review/SKILL.md",
  canonical = ".agents/skills/review/SKILL.md";
try {
  for (const dir of [source, a, b, c, work]) fs.mkdirSync(dir);
  git("init");
  git("symbolic-ref", "HEAD", "refs/heads/main");
  git("init", "--bare", remote);
  git("--git-dir", remote, "symbolic-ref", "HEAD", "refs/heads/main");
  git("remote", "add", "origin", remote);
  const coreVersion = require("../packages/ai-jue-core/package.json").version;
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
          ? { peerDependencies: { "ai-jue-core": "^" + coreVersion } }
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
    JSON.stringify({ name: "ai-jue-core", version: coreVersion }),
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
  put(source, ".gitignore", "node_modules/\n*.local.md\n");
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
    "jue.config.js",
    'module.exports={presets:["neutral"],extensions:["ai-jue-adapter-claude","ai-jue-adapter-codex"],targets:{claude:{artifact:"project"},codex:{artifact:"project"}}};',
  );
  git("add", ".");
  git("commit", "-m", "setup before review");
  const beforeReview = git("rev-parse", "HEAD");
  put(source, canonical, doc("version one"));
  put(source, ".agents/skills/review/references/check.md", "test marker");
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
  for (const home of [a, b, c]) {
    put(home, ".claude/skills/private/SKILL.md", "private");
    // The unknown-target contract must not depend on an actual Agent remaining
    // absent from the distribution catalog (Grok now has its own Adapter).
    assert.match(run(home, [
      "init", "--sync-repo", remote, "--adapter", "claude",
      "--adapter", "codex", "--adapter", "jue-smoke-unknown-adapter",
    ], false), /Unknown selected Adapter: jue-smoke-unknown-adapter|Cannot find module 'jue-smoke-unknown-adapter'/);
    assert.ok(!fs.existsSync(path.join(home, ".ai-jue/sync/device.json")));
    run(home, [
      "init", "--sync-repo", remote, "--adapter", "claude", "--adapter", "codex",
    ]);
    assert.match(
      run(home, ["apply", "--sync", "--dry-run"], false),
      new RegExp(first),
    );
    run(home, ["apply", "--sync", "--trust-revision", first, "--dry-run"]);
    assert.equal(fs.existsSync(path.join(home, skill)), home === a);
    run(home, ["apply", "--sync", "--trust-revision", first]);
    if (home === a) {
      const state = JSON.parse(run(home, ["inspect", "--sync"]));
      assert.ok(!state.managed.includes("ai-jue-adapter-claude/review"), "must not claim pre-existing copy");
      run(home, ["apply", "--sync", "--trust-revision", first, "--accept-remote", "ai-jue-adapter-claude/review"]);
    }
    assert.deepEqual(JSON.parse(run(home, ["inspect", "--sync"])).targets, ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]);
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
  const bindingFile = ".ai-jue/sync/device.json";
  const other = get(a, bindingFile);
  const envelope = JSON.parse(other);
  envelope.data += " ";
  put(a, bindingFile, JSON.stringify(envelope));
  assert.match(run(a, ["apply", "--sync"], false), /Untrusted device state/);
  put(a, bindingFile, other);
  assert.notEqual(spawnSync(process.execPath, [receiver], { env: inherited }).status, 0);
  const receipt = spawnSync(process.execPath, [receiver, b], {
    cwd: work, env: inherited, encoding: "utf8",
  });
  assert.notEqual(receipt.status, 0);
  assert.equal(get(a, ".ai-jue/sync/device.json"), other);
  assert.match(receipt.stderr, /mismatch/);
  const checkout = path.join(b, ".ai-jue/sync/checkout");
  if (process.argv.includes("--timeout")) {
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
    assert.match(JSON.parse(run(b, ["inspect", "--sync"])).status, /^Current/);
  }
  if (process.argv.includes("--native")) {
    // Windows Codex resolves user skills from the OS profile, even with a redirected HOME.
    const nativeHome = fs.realpathSync(process.platform === "win32"
      ? os.userInfo().homedir
      : process.env.JUE_NATIVE_HOME || os.homedir());
    const nativeName = "jue-native-smoke-" + require("node:crypto").randomUUID();
    const nativeRoots = [
      path.join(nativeHome, ".agents", "skills", nativeName),
      path.join(nativeHome, ".claude", "skills", nativeName),
    ];
    const created = [];
    try {
      for (const root of nativeRoots) {
        const parent = path.dirname(root);
        fs.mkdirSync(parent, { recursive: true });
        if (fs.realpathSync(parent) !== parent) throw Error("Use a native skill directory without redirects.");
        fs.mkdirSync(root);
        created.push(root);
        put(root, "SKILL.md", doc("version one").replace("name: review", "name: " + nativeName));
        put(root, "references/check.md", "test marker");
      }
      execFileSync(
        process.execPath,
        [path.join(__dirname, "verify-personal-skill.js")],
        {
          cwd: work,
          env: {
            ...env,
            HOME: nativeHome,
            USERPROFILE: nativeHome,
            JUE_NATIVE_HOME: nativeHome,
            JUE_NATIVE_SKILL_NAME: nativeName,
          },
          stdio: "inherit",
        },
      );
    } finally {
      for (const root of created) {
        for (const file of ["SKILL.md", "references/check.md"]) fs.rmSync(path.join(root, file), { force: true });
        const refs = path.join(root, "references");
        if (fs.existsSync(refs)) fs.rmdirSync(refs);
        fs.rmdirSync(root);
      }
    }
  }
  // Exercise the same commands as a second, configured project receiving a user skill.
  fs.rmSync(path.join(project, ".agents/skills/review"), { recursive: true });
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
  const reference = "skills/review/references/check.md";
  const publishedMarker = require("node:crypto").randomUUID();
  put(a, ".claude/" + reference, publishedMarker);
  put(a, skill, doc("version two"));
  assert.match(run(a, ["apply", "--sync"]), /"files":\[\]/);
  run(a, ["apply", "--sync", "--publish", "ai-jue-adapter-claude/review"]);
  // The body already matches the published form. A missing attachment must not look up to date.
  run(a, ["apply", "--sync"]);
  const ignored = ".claude/skills/review/references/notes.local.md";
  const published = git("--git-dir", remote, "rev-parse", "main");
  put(a, ignored, "local note");
  for (const flags of [["--dry-run"], []]) {
    const result = run(a, ["apply", "--sync", "--publish", "ai-jue-adapter-claude/review", ...flags], false);
    assert.match(result, /Git excluded/);
    assert.doesNotMatch(result, /Already published/);
    assert.equal(git("--git-dir", remote, "rev-parse", "main"), published);
    assert.equal(get(a, ignored), "local note");
  }
  fs.unlinkSync(path.join(a, ignored));
  put(b, skill, doc("offline edit"));
  assert.match(run(b, ["apply", "--sync"], false), /Conflict: ai-jue-adapter-claude\/review/);
  assert.match(get(b, skill), /offline edit/);
  assert.match(get(b, canonical), /version two/);
  assert.match(run(b, ["apply", "--sync"], false), /Conflict: ai-jue-adapter-claude\/review/);
  assert.equal(get(b, ".claude/" + reference), "test marker");
  assert.equal(get(b, ".agents/" + reference), publishedMarker);
  // Keep the last fetched revision visible offline, even while only one target has applied it.
  const history = () => JSON.parse(run(b, ["inspect", "--sync", "--history"]));
  const fetched = history();
  assert.equal(fetched[0].revision, git("--git-dir", remote, "rev-parse", "main"));
  assert.notEqual(fetched[0].revision, first);
  const offline = path.join(tmp, "offline.git");
  fs.renameSync(remote, offline);
  try {
    assert.match(run(b, ["apply", "--sync"], false), /Git fetch failed/);
    assert.deepEqual(history(), fetched);
    assert.match(get(b, skill), /offline edit/);
    assert.match(get(b, canonical), /version two/);
    // C was offline before publication. It must keep its last complete copy.
    assert.match(run(c, ["apply", "--sync"], false), /Git fetch failed/);
    assert.equal(JSON.parse(run(c, ["inspect", "--sync"])).version, first);
    for (const dir of [".agents/", ".claude/"])
      assert.equal(get(c, dir + reference), "test marker");
  } finally {
    fs.renameSync(offline, remote);
  }
  run(c, ["apply", "--sync"]);
  assert.equal(JSON.parse(run(c, ["inspect", "--sync"])).version, published);
  assert.deepEqual(JSON.parse(run(c, ["apply", "--sync"])).files, []);
  const comparison = JSON.parse(
    run(b, ["apply", "--sync", "--compare", "ai-jue-adapter-claude/review"]),
  );
  assert.equal(comparison.version, fetched[0].revision);
  assert.ok(comparison.pairs.some((p) => p.file === "SKILL.md"));
  run(b, [
    "apply",
    "--sync",
    "--accept-remote",
    "ai-jue-adapter-claude/review",
    "--trust-revision",
    comparison.version,
  ]);
  assert.match(get(b, skill), /version two/);
  for (const home of [a, b, c])
    for (const dir of [".agents/", ".claude/"])
      assert.equal(get(home, dir + reference), publishedMarker);
  // Selecting a commit from before the skill existed must never publish its deletion.
  const restore = ["apply", "--sync", "--restore", "ai-jue-adapter-claude/review", "--revision"];
  for (const flags of [["--dry-run"], []]) {
    assert.match(run(b, [...restore, beforeReview, ...flags], false), /does not contain/);
    assert.equal(git("--git-dir", remote, "rev-parse", "main"), comparison.version);
    assert.match(get(b, skill), /version two/);
  }
  assert.match(run(b, [...restore, first + "a", "--dry-run"], false), /full historical commit ID/);
  run(b, [
    "apply",
    "--sync",
    "--restore",
    "ai-jue-adapter-claude/review",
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
    fs.readFileSync(path.join(work, ".agents/skills/collected/assets/data.bin")),
    Buffer.from([0, 255, 0]),
  );
  assert.ok(!fs.existsSync(path.join(work, ".agents/skills/private")));
  put(work, ".agents/skills/collected/assets/extra.txt", "owned by the asset repo");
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
  assert.ok(preview.conflicts.includes(".agents/skills/collected/assets/extra.txt"));
  run(a, collect, false, work);
  assert.equal(
    get(work, ".agents/skills/collected/assets/extra.txt"),
    "owned by the asset repo",
  );
  git("pull", "--ff-only", "origin", "main");
  checkScheduledReceive(b, receiver);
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
  put(source, ".agents/skills/review/scripts/check.js", "// requires review\n");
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
    "jue.config.js",
    'module.exports={presets:["neutral"],extensions:["ai-jue-adapter-claude","ai-jue-adapter-codex"],capabilities:{external:{source:"file:./vendor/external",type:"skill"}}};',
  );
  put(source, "vendor/external/SKILL.md", doc("committed input").replace("name: review", "name: external"));
  git("add", ".");
  git("commit", "-m", "tracked source");
  git("push", "origin", "main");
  run(b, ["apply", "--sync", "--trust-revision", git("rev-parse", "HEAD")]);
  assert.match(get(b, ".claude/skills/external/SKILL.md"), /committed input/);
  git("rm", "-r", ".agents/skills/review");
  git("commit", "-m", "remove upstream skill");
  git("push", "origin", "main");
  assert.match(run(b, ["apply", "--sync", "--trust-revision", git("rev-parse", "HEAD"),
    "--accept-remote", "ai-jue-adapter-claude/review"], false), /Local copy preserved/);
  assert.match(get(b, skill), /version one/);
  run(b, ["apply", "--sync", "--trust-revision", git("rev-parse", "HEAD")]);
  assert.match(get(b, skill), /version one/);
  assert.ok(!JSON.parse(run(b, ["inspect", "--sync"])).managed.includes("ai-jue-adapter-claude/review"));
  if (process.argv.includes("--scale")) {
    // One active target tree with 100 enrolled skills and 900 unrelated originals.
    for (let i = 1; i < 100; i++)
      put(source, ".agents/skills/sample-" + i + "/SKILL.md", "Item " + i);
    for (let i = 0; i < 900; i++)
      put(b, ".agents/skills/local-" + i + "/SKILL.md", "Local " + i);
    git("add", ".");
    git("commit", "-m", "scale fixture");
    git("push", "origin", "main");
    run(b, ["apply", "--sync", "--trust-revision", git("rev-parse", "HEAD")]);
    const state = JSON.parse(run(b, ["inspect", "--sync"]));
    assert.equal(state.managed.filter(key => key.startsWith("ai-jue-adapter-codex/")).length, 100);
    // Instrument the Node filesystem methods only in the two isolated receive processes.
    const probe = path.join(tmp, "reads.cjs");
    const log = path.join(tmp, "reads.log");
    put(tmp, "reads.cjs", String.raw`
      const fs = require("node:fs"), path = require("node:path");
      for (const [api, key] of [[fs, "readFileSync"], [fs, "readFile"], [fs.promises, "readFile"]]) {
        const original = api[key];
        api[key] = function(file, ...args) {
          if (typeof file === "string") {
            const name = path.relative(${JSON.stringify(b)}, file).split(path.sep).join("/");
            if (name.startsWith(".agents/skills/") || name.startsWith(".claude/skills/"))
              fs.appendFileSync(${JSON.stringify(log)}, name + "\n");
          }
          return original.call(this, file, ...args);
        };
      }
    `);
    function reads() {
      fs.writeFileSync(log, "");
      env.NODE_OPTIONS = '--require="' + probe.replaceAll("\\", "/") + '"';
      try { run(b, ["apply", "--sync"]); }
      finally { delete env.NODE_OPTIONS; }
      return [...new Set(fs.readFileSync(log, "utf8").split("\n").filter(Boolean))].sort();
    }
    // Changing the CLI display language must keep the incremental sync baseline.
    env.AI_JUE_LANG = env.AI_JUE_LANG === "zh" ? "en" : "zh";
    assert.deepEqual(reads(), []);
    put(source, ".agents/skills/sample-1/references/check.md", "incremental");
    git("add", ".");
    git("commit", "-m", "one attachment");
    git("push", "origin", "main");
    assert.deepEqual(reads(), [".agents/skills/sample-1/SKILL.md", ".agents/skills/sample-1/references/check.md",
      ".claude/skills/sample-1/SKILL.md", ".claude/skills/sample-1/references/check.md"]);
    assert.equal(get(b, ".agents/skills/sample-1/references/check.md"), "incremental");
    console.log("1,000 Codex skills, 100 managed. No-op read 0 targets. One update read only its two projections.");
  }
  run(b, ["apply", "--sync", "--disconnect"]);
  assert.match(run(b, ["inspect", "--sync"]), /disconnected/);
  assert.match(get(b, skill), /version one/);
  console.log(
    "Personal sync: three homes, offline recovery, Git receive/publish, conflict resolution, restore, selective capture and disconnect passed.",
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}

// The normal CLI must also enroll a reviewed, locked external Adapter.
execFileSync(process.execPath, [path.join(__dirname, "smoke-personal-sync-enrollment.js")], { stdio: "inherit" });
