const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const cliPath = path.join(repoRoot, "packages", "ai-jue", "dist", "cli.js");
const nodeModulesPath = path.join(repoRoot, "node_modules");

// Bound CLI root discovery even when TMPDIR is inside another checkout.
function createProject(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync("git", ["init", "--quiet", "--template="], {
    cwd: root,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT },
  });
  return root;
}

function runApplySmoke(preset) {
  const tmpDir = createProject(`ai-jue-smoke-${preset}-`);
  try {
    checkPreset(preset, tmpDir);
    if (preset === "internal" && process.argv.includes("--native")) {
      // An isolated build alone cannot detect a stale entry shadowing the new preset.
      const entry = ".agents/skills/jue";
      if (fs.existsSync(path.join(repoRoot, entry))) {
        const fresh = path.join(tmpDir, entry);
        for (const file of fs.readdirSync(fresh, { recursive: true })) {
          const expected = path.join(fresh, file);
          if (!fs.statSync(expected).isFile()) continue;
          const local = path.join(repoRoot, entry, file);
          if (!fs.existsSync(local) || !fs.readFileSync(expected).equals(fs.readFileSync(local)))
            throw Error("Review local jue output (" + file + ") with npx jue apply --adapter codex --dry-run");
        }
      }
      const probe = spawnSync(process.execPath, [path.join(__dirname, "verify-bootstrap.js")], {
        cwd: tmpDir, stdio: "inherit", timeout: 60000,
        env: { HOME: path.join(fs.realpathSync(tmpDir), "home"), PATH: process.env.PATH },
      });
      if (probe.status !== 0) throw Error("Native bootstrap verification failed");
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function checkPreset(preset, tmpDir) {
  const configFile = path.join(tmpDir, "jue.config.js");
  // Exercise the same preset order, language and adapters that contributors use.
  if (preset === "internal") {
    fs.copyFileSync(path.join(repoRoot, "jue.config.js"), configFile);
  } else {
    fs.writeFileSync(
      configFile,
      `module.exports = { presets: ["${preset}"], language: "en", extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"] };\n`,
    );
  }

  fs.symlinkSync(path.join(repoRoot, "packages"), path.join(tmpDir, "packages"), "dir");
  fs.symlinkSync(path.join(repoRoot, "node_modules"), path.join(tmpDir, "node_modules"), "dir");

  const env = {
    ...process.env,
    HOME: path.join(tmpDir, "home"), USERPROFILE: path.join(tmpDir, "home"), JUE_HOME: path.join(tmpDir, "home/.ai-jue"),
    NODE_PATH: process.env.NODE_PATH
      ? `${nodeModulesPath}${path.delimiter}${process.env.NODE_PATH}`
      : nodeModulesPath,
  };

  const apply = (...args) => spawnSync(process.execPath, [cliPath, "apply", "--all", ...args], {
    cwd: tmpDir,
    env,
    encoding: "utf8",
  });

  const result = apply();
  if (result.status !== 0) {
    throw new Error(
      `Smoke apply failed for preset "${preset}":\n${result.stdout}\n${result.stderr}`,
    );
  }

  const requiredOutputs = ["AGENTS.md", "CLAUDE.md"];

  if (preset === "base") {
    for (const skill of ["jue"]) {
      requiredOutputs.push(
        path.join(".claude", "skills", skill, "SKILL.md"),
        path.join(".agents", "skills", skill, "SKILL.md"),
      );
    }
  }
  if (preset === "internal") {
    requiredOutputs.push(
      ".claude/commands/repo-governance.md",
      ".claude/skills/adapter-creator/references/antigravity-native-mapping.md",
      ".agents/skills/adapter-creator/SKILL.md",
      ".agents/skills/ai-jue-antigravity-adapter/SKILL.md",
      ".agents/skills/jue/SKILL.md",
    );
  }

  const missing = requiredOutputs.filter((file) => !fs.existsSync(path.join(tmpDir, file)));
  if (missing.length > 0) {
    throw new Error(
      `Smoke apply missing outputs for preset "${preset}": ${missing.join(", ")}`,
    );
  }

  if (preset === "internal") {
    // Updating a managed block preserves the checkout's final newline.
    const instructions = (dir) => fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8")
      .replace(/\r\n/g, "\n").replace(/\n$/, "");
    if (instructions(tmpDir) !== instructions(repoRoot)) {
      throw new Error("AGENTS.md differs from the presets. Preview and run npm run bootstrap.");
    }
    // Linked worktrees share info/exclude. Keep exact bootstrap exclusions in this repo.
    const generated = fs.readdirSync(path.join(tmpDir, ".agents/skills"), { recursive: true, withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => "/" + path.relative(tmpDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/")).sort();
    const rules = fs.readFileSync(path.join(repoRoot, ".gitignore"), "utf8").split(/\r?\n/)
      .filter(rule => rule.startsWith("/.agents/skills/")).sort();
    if (JSON.stringify(generated) !== JSON.stringify(rules)) {
      throw new Error("Match .gitignore to the generated files: " + generated.join(", "));
    }
    const check = apply("--check");
    if (check.status !== 0) {
      throw new Error(`Repository bootstrap is not stable:\n${check.stdout}\n${check.stderr}`);
    }
  }
}

/**
 * Exercises the real `jue apply` CLI (not just vitest) for a `write()`-
 * capable Adapter's `--dry-run`/`--check`/apply/second-apply behavior, per
 * JUE-108's acceptance bar: zero-write preview, read-only check with stable
 * exit codes, and a zero-diff second apply. Drift-conflict blocking itself
 * is proven at the engine level (`core-executor.test.ts`) by constructing an
 * ArtifactChange against a tampered file directly — within a single `jue
 * apply` invocation, `write()` always recomputes `beforeHash` from the
 * disk state it just read immediately before `applyExecution` checks it
 * again, so there is no real time gap for external drift to land in.
 */
function runCoreExecutorSmoke() {
  const tmpDir = createProject("ai-jue-smoke-core-executor-");
  const configFile = path.join(tmpDir, "jue.config.js");
  fs.writeFileSync(
    configFile,
    `module.exports = { presets: ["internal"], language: "en", extensions: ["ai-jue-adapter-claude"] };\n`,
  );

  fs.symlinkSync(path.join(repoRoot, "packages"), path.join(tmpDir, "packages"), "dir");
  fs.symlinkSync(path.join(repoRoot, "node_modules"), path.join(tmpDir, "node_modules"), "dir");

  const env = {
    ...process.env,
    HOME: path.join(tmpDir, "home"), USERPROFILE: path.join(tmpDir, "home"), JUE_HOME: path.join(tmpDir, "home/.ai-jue"),
    NODE_PATH: process.env.NODE_PATH
      ? `${nodeModulesPath}${path.delimiter}${process.env.NODE_PATH}`
      : nodeModulesPath,
  };
  const run = (args) =>
    spawnSync(process.execPath, [cliPath, ...args], { cwd: tmpDir, env, encoding: "utf8" });
  const claudeMdPath = path.join(tmpDir, "CLAUDE.md");

  const dryRun = run(["apply", "--adapter", "claude", "--dry-run"]);
  if (dryRun.status !== 0) {
    throw new Error(`--dry-run should exit 0:\n${dryRun.stdout}\n${dryRun.stderr}`);
  }
  if (fs.existsSync(claudeMdPath)) {
    throw new Error("--dry-run must be zero-write, but CLAUDE.md was created");
  }

  const checkBefore = run(["apply", "--adapter", "claude", "--check"]);
  if (checkBefore.status !== 3) {
    throw new Error(
      `--check on an unapplied project should exit 3 (pending changes), got ${checkBefore.status}:\n${checkBefore.stdout}`,
    );
  }
  if (fs.existsSync(claudeMdPath)) {
    throw new Error("--check must be zero-write, but CLAUDE.md was created");
  }

  const apply = run(["apply", "--adapter", "claude"]);
  if (apply.status !== 0) {
    throw new Error(`apply should exit 0:\n${apply.stdout}\n${apply.stderr}`);
  }
  if (!fs.existsSync(claudeMdPath)) {
    throw new Error("apply did not write CLAUDE.md");
  }

  const checkAfter = run(["apply", "--adapter", "claude", "--check"]);
  if (checkAfter.status !== 0) {
    throw new Error(
      `--check after a clean apply should exit 0 (no-change), got ${checkAfter.status}:\n${checkAfter.stdout}`,
    );
  }

  const mtimeBeforeSecondApply = fs.statSync(claudeMdPath).mtimeMs;
  const secondApply = run(["apply", "--adapter", "claude"]);
  if (secondApply.status !== 0) {
    throw new Error(`second apply should exit 0:\n${secondApply.stdout}\n${secondApply.stderr}`);
  }
  if (fs.statSync(claudeMdPath).mtimeMs !== mtimeBeforeSecondApply) {
    throw new Error("second apply rewrote CLAUDE.md; it must be a zero-diff no-op");
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
}

function main() {
  runApplySmoke("base");
  runApplySmoke("internal");
  console.log("Smoke apply checks passed for base/internal presets.");

  runCoreExecutorSmoke();
  console.log("Core executor (--dry-run/--check/apply/second-apply) smoke checks passed.");
}

main();
