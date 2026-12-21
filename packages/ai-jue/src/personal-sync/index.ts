import { ensureUserRuntime, readDeviceState, writeDeviceState } from "../ownership";
import { userRuntime, CONFIG_FILE } from "../paths";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { createRepository } from "./create-repository";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import type { Arguments } from "yargs";
import {
  parseFrontmatter,
  type ArtifactChange,
} from "ai-jue-core";
import {
  packageManagerExecutable,
  packageManagerSpawnOptions,
} from "../package-manager";
import {
  capture,
  equal,
  equivalentSkills,
  filesAt,
  hashes,
  planFiles,
  safe,
  skillName,
  skillNames,
  skillDirectory,
  targetName,
  type Fingerprints,
  type Target,
} from "./skills";
import { transact, recover, undo } from "./transaction";
import { git, stagePublication, transfer } from "./git";
import { schedule } from "./schedule";

interface Binding {
  schema: 3;
  home: string;
  runtime: string;
  seen?: string;
  retry?: string[];
  generator?: string;
  source: string;
  branch: string;
  targets: Target[];
  selected: string[];
  job?: string;
  version?: string;
  lastApplied?: string;
  directories?: Record<string, string>;
  base: Record<string, Fingerprints>;
  status: string;
}
const data = () => safe(userRuntime(), "sync");
const receiver = path.join(__dirname, "receive.js");
const CURRENT = "Current; native discovery unconfirmed";
const cache = () => safe(data(), "checkout");
const statePath = () => safe(data(), "device.json");
function load(): Binding {
  if (!fs.existsSync(statePath()))
    throw new Error("Bind a repository with jue init --sync-repo first.");
  const state = readDeviceState<Binding>(statePath());
  if (state.schema !== 3 || state.home !== os.homedir() || state.runtime !== userRuntime())
    throw new Error("Unknown or mismatched device binding. Choose an empty JUE_HOME.");
  return state;
}
function save(state: Binding): void {
  writeDeviceState(statePath(), state);
}
function sourceLocation(raw: string): string {
  if (
    /^(?:https:\/\/github\.com\/|git@github\.com:)[\w.-]+\/[\w.-]+\/?$/.test(
      raw,
    )
  )
    return raw;
  if (fs.existsSync(raw) && fs.statSync(raw).isDirectory())
    return fs.realpathSync(raw);
  throw new Error(
    "Select a local Git repository or a credential-free GitHub repository URL.",
  );
}
function list(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.map(String))] : [];
}
/** Git fetch and local readback share a process lock across the scheduler, CLI and editor. */
class BusyError extends Error {}

async function exclusive(action: () => Promise<void>): Promise<void> {
  fs.mkdirSync(data(), { recursive: true, mode: 0o700 });
  const lock = safe(data(), "active");
  const id = process.pid + "-" + randomUUID();
  const candidate = fs.mkdtempSync(path.join(data(), "acquire-"));
  // Rename a populated directory atomically. A stale lock can only be released
  // by removing its exact owner token, never by deleting a successor's lock.
  fs.writeFileSync(path.join(candidate, id), "", { flag: "wx" });
  try {
    if (fs.existsSync(lock)) {
      const [owner] = fs.readdirSync(lock);
      if (owner && /^\d+-[a-f0-9-]+$/.test(owner)) {
        try {
          process.kill(Number(owner.split("-")[0]), 0);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ESRCH") {
            fs.unlinkSync(path.join(lock, owner));
            fs.rmdirSync(lock);
          }
        }
      }
    }
    try {
      fs.renameSync(candidate, lock);
    } catch (error) {
      if (fs.existsSync(lock)) throw new BusyError("Personal sync is busy on this device. Retry shortly.");
      throw error;
    }
  } finally {
    if (fs.existsSync(candidate)) {
      fs.unlinkSync(path.join(candidate, id));
      fs.rmdirSync(candidate);
    }
  }
  try {
    await action();
  } finally {
    fs.unlinkSync(path.join(lock, id));
    fs.rmdirSync(lock);
  }
}
export async function bind(argv: Arguments): Promise<void> {
  ensureUserRuntime(os.homedir(), true);
  await exclusive(async () => {
    const targets = [...new Set(list(argv.adapter).map(targetName))];
    if (!targets.length) throw new Error("Select at least one --adapter.");
    if (fs.existsSync(statePath()))
      throw new Error("A repository is bound. Disconnect it first.");
    const selected = list(argv.skill).map(skillName);
    let source = argv["create-private"]
      ? await createRepository(
          String(argv["create-private"]),
          targets,
          argv.from ? targetName(String(argv.from)) : undefined,
          selected,
        )
      : sourceLocation(String(argv["sync-repo"]));
    let trackedBranch: string | undefined;
    if (
      path.isAbsolute(source) &&
      git(source, "rev-parse", "--is-bare-repository") === "false"
    ) {
      const branch = git(source, "symbolic-ref", "--short", "HEAD");
      const remote = git(
        source,
        "config",
        "--get",
        "branch." + branch + ".remote",
      );
      trackedBranch = git(
        source,
        "config",
        "--get",
        "branch." + branch + ".merge",
      ).replace(/^refs\/heads\//, "");
      const url = git(source, "remote", "get-url", remote);
      source = sourceLocation(
        url.startsWith(".") ? path.resolve(source, url) : url,
      );
    }
    const dir = fs.mkdtempSync(path.join(data(), "clone-"));
    try {
      await transfer(data(), "clone", [
        "--config",
        "core.autocrlf=false",
        "--no-checkout",
        "--",
        source,
        dir,
      ]);
      const branch =
        trackedBranch ??
        git(dir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(
          /^origin\//,
          "",
        );
      git(
        dir,
        "rev-parse",
        "--verify",
        "refs/remotes/origin/" + branch + "^{commit}",
      );
      fs.renameSync(dir, cache());
      save({
        schema: 3, home: os.homedir(), runtime: userRuntime(),
        source,
        branch,
        targets,
        selected: argv["create-private"] ? [] : selected,
        base: {},
        status: "bound",
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
/** Failed fetches can truncate FETCH_HEAD. The tracking ref still names the last fetched branch tip. */
export function history(): { revision: string; label: string }[] {
  const ref = "refs/remotes/origin/" + load().branch;
  return git(cache(), "log", "-30", "--format=%H%x00%s", ref)
    .split("\n")
    .map((line) => {
      const [revision, label] = line.split("\0");
      return { revision, label };
    });
}
export function inspectSync(
  diagnostics: boolean,
): (Binding & { automatic: boolean; pending?: string[] }) | { status: string } {
  if (!fs.existsSync(statePath())) return { status: "disconnected" };
  const binding = load();
  const state = { ...binding, automatic: Boolean(binding.job) };
  if (!diagnostics) return state;
  const pending = Object.entries(state.base)
    .filter(([key, baseline]) => {
      const [target, name] = key.split("/");
      const directory = state.directories?.[target];
      return (
        directory &&
        !equal(
          hashes(filesAt(os.homedir(), directory + "/" + skillName(name))),
          baseline,
        )
      );
    })
    .map(([key]) => key);
  return { ...state, pending };
}
async function incoming(state: Binding): Promise<string> {
  await transfer(cache(), "fetch", [
    "--no-tags",
    "origin",
    "refs/heads/" + state.branch,
  ]);
  return git(cache(), "rev-parse", "--verify", "FETCH_HEAD^{commit}");
}
function assertTrusted(
  state: Binding,
  version: string,
  approval: unknown,
): Set<string> | undefined {
  const previous = state.seen ?? state.version;
  if (approval !== undefined && approval !== version)
    throw new Error("Remote revision changed. Preview again.");
  if (approval === version) return;
  const touched = new Set<string>();
  if (version === previous) return touched;
  if (previous) {
    const changes = git(
      cache(),
      "diff",
      "--raw",
      "-z",
      "--no-renames",
      previous,
      version,
    );
    // Git raw -z pairs a mode/status header with its exact, unquoted path.
    const fields = changes.split("\0");
    let safeChanges = true;
    for (let i = 0; fields[i]; i += 2) {
      const modes = fields[i]
        .split(" ")
        .slice(0, 2)
        .map((m) => m.replace(/^:/, ""));
      if (
        !modes.every((m) => m === "100644" || m === "000000") ||
        !/^\.agents\/skills\/[\w.-]+\/(?:SKILL\.md|references\/[\w./-]+\.md)$/.test(
          fields[i + 1],
        )
      ) {
        safeChanges = false;
        break;
      }
      touched.add(skillName(fields[i + 1].split("/")[2]));
      if (modes[1] !== "000000" && fields[i + 1].endsWith("/SKILL.md")) {
        // A Markdown skill can carry hook configuration, tool grants or dynamic shell directives.
        // Only ordinary prose with descriptive frontmatter qualifies for unattended receive.
        const text = git(cache(), "show", version + ":" + fields[i + 1]);
        const { attributes, frontmatterText } = parseFrontmatter(text);
        if (
          (frontmatterText === null && text.trimStart().startsWith("---")) ||
          Object.entries(attributes).some(
            ([key, value]) =>
              !["name", "description"].includes(key) ||
              typeof value !== "string",
          ) ||
          /!\s*`|^\s*`{3}!/m.test(text)
        ) {
          safeChanges = false;
          break;
        }
      }
    }
    if (safeChanges) return touched;
  }
  const changed = state.version
    ? git(cache(), "diff", "--stat", state.version, version)
    : git(cache(), "ls-tree", "--name-only", version);
  process.stdout.write(changed + "\n");
  throw new Error(
    "Review repository contents and executable changes, then pass --trust-revision " +
      version,
  );
}
function checkout(version: string): void {
  if (
    fs.existsSync(path.join(cache(), ".git", "index")) &&
    git(
      cache(),
      "status",
      "--porcelain",
      "--untracked-files=normal",
      "--",
      ".",
      ":(exclude)node_modules",
    )
  )
    throw new Error(
      "The managed checkout contains local changes. Review it before receiving.",
    );
  git(cache(), "checkout", "--detach", version);
  if (!fs.existsSync(safe(cache(), CONFIG_FILE)))
    throw new Error("Expected a Jue 3 asset repository with " + CONFIG_FILE);
  const lock = safe(cache(), "package-lock.json");
  if (fs.existsSync(path.join(cache(), "package.json")) && !fs.existsSync(lock))
    throw new Error(
      "A package-lock.json is required for reproducible npm dependencies.",
    );
  if (fs.existsSync(lock)) {
    const stamp = path.join(data(), "installed");
    const digest = git(cache(), "rev-parse", version + ":package-lock.json");
    if (
      !fs.existsSync(stamp) ||
      fs.readFileSync(stamp, "utf8") !== digest ||
      !fs.existsSync(path.join(cache(), "node_modules"))
    ) {
      fs.rmSync(stamp, { force: true });
      installDependencies(cache());
      fs.writeFileSync(stamp, digest);
    }
  }
}
function installDependencies(root: string) {
  const result = spawnSync(packageManagerExecutable("npm"),
    ["ci", "--ignore-scripts", "--no-audit", "--no-fund"],
    { ...packageManagerSpawnOptions(root), timeout: 180_000, windowsHide: true, stdio: "ignore" });
  if (result.status !== 0) throw new Error("Locked dependency installation failed.");
}
/** Materialize into an empty home. Only enrolled skill files can enter the real user transaction. */
function render(state: Binding, home: string, repo = cache(), names = state.selected): void {
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "render.js"), state.targets.join(","), ...names],
    {
      cwd: repo,
      timeout: 120_000,
      windowsHide: true,
      killSignal: "SIGKILL",
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: home,
        JUE_HOME: path.join(home, ".ai-jue"),
        USERPROFILE: home,
        AI_JUE_DISABLE_AUTO_INSTALL: "1",
      },
    },
  );
  if (result.status !== 0)
    throw new Error(
      "Frozen skill generation failed (" +
        (result.status ?? "spawn") +
        "). Check the asset configuration, lock and installed Adapters.",
    );
}
async function receive(
  state: Binding,
  stage: string,
  argv: Arguments,
  version: string,
  generator: string,
  affected?: Set<string>,
): Promise<void> {
  const changes: ArtifactChange[] = [],
    pending: string[] = [],
    conflicts: string[] = [];
  if (argv["accept-remote"] && argv["trust-revision"] !== version)
    throw new Error(
      "Compare the remote skill, then select its exact --trust-revision " +
        version,
    );
  const accept = String(argv["accept-remote"] ?? "").replace(/^grok\//, "codex/");
  let matched = false;
  const next: Binding["base"] = { ...state.base };
  const directories: Record<string, string> = {};
  for (const target of state.targets) {
    const relative = skillDirectory(target, cache());
    directories[target] = relative;
    const names = affected ?? new Set([
      ...skillNames(stage, relative),
      ...Object.keys(state.base)
        .filter((key) => key.startsWith(target + "/"))
        .map((key) => key.slice(target.length + 1)),
    ]);
    for (const name of names) {
      if (state.selected.length && !state.selected.includes(name)) continue;
      const key = target + "/" + skillName(name),
        dir = relative + "/" + name;
      const local = filesAt(os.homedir(), dir),
        remote = filesAt(stage, dir);
      const original = state.base[key] ?? {},
        current = hashes(local),
        desired = hashes(remote);
      const accepted = accept === key;
      if (accepted) matched = true;
      // Accepting a remote version never authorizes deleting a local skill.
      if (!remote.size) {
        if (accepted) throw new Error("Remote skill is absent. Local copy preserved.");
        delete next[key];
        continue;
      }
      if (equivalentSkills(local, remote)) {
        if (accepted || state.base[key]) next[key] = current;
        continue;
      }
      if (!accepted && !equal(current, original)) {
        if (equal(desired, original)) pending.push(key);
        else conflicts.push(key);
        continue;
      }
      changes.push(...planFiles(dir, local, remote));
      next[key] = desired;
    }
  }
  const report = {
    version,
    files: changes.map((c) => ({ path: c.path, action: c.kind })),
    pending,
    conflicts,
    native: "unconfirmed",
  };
  process.stdout.write(JSON.stringify(report) + "\n");
  if (argv["accept-remote"] && !matched) throw new Error("Selected skill was not found.");
  if (argv["dry-run"]) return;
  const updated: Binding = {
    ...state,
    seen: version, generator,
    retry: [...conflicts, ...pending],
    version: conflicts.length || pending.length ? state.version : version,
    lastApplied: new Date().toISOString(),
    base: next,
    directories,
    status: conflicts.length
      ? "Unresolved: " + conflicts.join(", ")
      : pending.length
        ? "Local changes: " + pending.join(", ")
        : CURRENT,
  };
  transact(data(), state, updated, changes, save);
  if (pending.length) process.exitCode = 3;
  if (conflicts.length) {
    process.stderr.write("Conflict: " + conflicts.join(", ") + ". Compare both versions before accepting or publishing.\n");
    process.exitCode = 3;
  }
}
/** Immediate triggers may race registration. Wait only on the device lock,
 * then recheck the activation before recovery or any network access. */
export async function sync(argv: Arguments, job?: string): Promise<void> {
  load();
  for (let attempt = 0; ; attempt++) {
    try {
      return await exclusive(() => syncLocked(argv, job));
    } catch (error) {
      if (!job || !(error instanceof BusyError) || attempt >= 20) throw error;
      await delay(250);
    }
  }
}

async function syncLocked(argv: Arguments, job?: string): Promise<void> {
  if (job !== undefined && (!job || load().job !== job))
    throw new Error("Automatic receive is disabled or this job has expired.");
  if (
    (argv["dry-run"] || argv.compare) &&
    fs.existsSync(path.join(data(), "pending.json"))
  )
    throw new Error("Retry the interrupted receive first.");
  if (!argv["dry-run"] && !argv.compare) recover(data(), save);
  const state = load();
  try {
    if (
      (argv.disconnect || argv.automatic !== undefined || argv.undo) &&
      argv["dry-run"]
    )
      throw new Error("Device management cannot be combined with preview.");
    if (argv.undo) {
      if (state.job)
        throw new Error("Turn off automatic receive before undo.");
      return undo(data(), state, save);
    }
    if (argv.disconnect || argv.automatic !== undefined) {
      if (argv.automatic === "on" && !state.version)
        throw new Error(
          "Receive a reviewed revision before enabling automatic updates.",
        );
      const enable = !argv.disconnect && argv.automatic === "on";
      if (enable && !state.job) {
        const id = randomUUID();
        schedule(true, receiver, data(), id);
        try {
          save({ ...state, job: id });
        } catch (error) {
          schedule(false, receiver, data(), id);
          throw error;
        }
      } else if (!enable && state.job) {
        schedule(false, receiver, data(), state.job);
        delete state.job;
        save(state);
      }
      if (argv.disconnect) {
        fs.rmSync(cache(), { recursive: true, force: true });
        fs.rmSync(path.join(data(), "installed"), { force: true });
        for (const name of ["backup.json", "comparison"])
          fs.rmSync(path.join(data(), name), {
            recursive: true,
            force: true,
          });
        fs.unlinkSync(statePath());
      }
      return;
    }
    const version = await incoming(state);
    const touched = assertTrusted(state, version, argv["trust-revision"]);
    const generator = JSON.stringify([require("../../package.json").version, process.versions.node,
      state.targets, state.selected, process.env.AI_JUE_LANG]);
    const incremental = touched && generator === state.generator && !argv.publish && !argv.restore && !argv.compare && !argv["accept-remote"];
    const affected = incremental ? new Set([...touched, ...(state.retry ?? []).map(key => key.split("/")[1])]) : undefined;
    if (affected && state.selected.length) {
      const selected = new Set(state.selected);
      for (const name of affected) if (!selected.has(name)) affected.delete(name);
    }
    if (affected && !affected.size) {
      if (!argv["dry-run"] && (version !== state.version || state.status !== CURRENT))
        save({ ...state, version, seen: version, status: CURRENT });
      process.stdout.write(JSON.stringify({ version, files: [], pending: [], conflicts: [], native: "unconfirmed" }) + "\n");
      return;
    }
    checkout(version);
    const stage = argv.compare ? safe(data(), "comparison") : fs.mkdtempSync(path.join(data(), "render-"));
    if (argv.compare) {
      fs.rmSync(stage, { recursive: true, force: true });
      fs.mkdirSync(stage, { mode: 0o700 });
    }
    try {
      render(state, stage, cache(), affected?.size ? [...affected] : state.selected);
      if (argv.publish || argv.restore) {
        await publish(state, version, argv, stage);
        return;
      }
      if (argv.compare) {
        const [adapter, name, extra] = String(argv.compare).split("/");
        const target = targetName(adapter);
        if (
          extra !== undefined ||
          !state.targets.includes(target) ||
          (state.selected.length && !state.selected.includes(name))
        )
          throw new Error("Select a bound TARGET/NAME.");
        const dir =
          (skillDirectory(target, cache())) + "/" + skillName(name);
        const local = filesAt(os.homedir(), dir),
          remote = filesAt(stage, dir);
        const pairs = [...new Set([...local.keys(), ...remote.keys()])]
          .filter(
            (f) =>
              !local.get(f)?.equals(remote.get(f) ?? Buffer.alloc(0)) ||
              !remote.has(f),
          )
          .map((file) => ({
            file,
            local: local.has(file)
              ? safe(os.homedir(), dir + "/" + file)
              : null,
            remote: remote.has(file) ? safe(stage, dir + "/" + file) : null,
          }));
        process.stdout.write(JSON.stringify({ version, pairs }) + "\n");
        return;
      }
      await receive(state, stage, argv, version, generator, affected);
    } finally {
      if (!argv.compare) fs.rmSync(stage, { recursive: true, force: true });
    }
  } catch (error) {
    if (!argv["dry-run"] && !argv.compare) {
      state.status = (error as Error).message;
      save(state);
    }
    throw error;
  }
}

/** Stage a single reviewed canonical skill in a disposable checkout, so a rejected push leaves user and cache files intact. */
async function publish(
  state: Binding,
  head: string,
  argv: Arguments,
  stage: string,
): Promise<void> {
  const parts = String(argv.publish ?? argv.restore).split("/");
  if (parts.length !== 2) throw new Error("Select TARGET/NAME.");
  const target = targetName(parts[0]),
    name = skillName(parts[1]);
  const key = target + "/" + name;
  if (
    !state.targets.includes(target) ||
    (state.selected.length && !state.selected.includes(name))
  )
    throw new Error("Skill is outside device selection.");
  if (state.version !== head && argv["trust-revision"] !== head) {
    const relative = (skillDirectory(target, cache())) + "/" + name;
    const remote = hashes(filesAt(stage, relative));
    if (!equal(remote, state.base[key] ?? {})) {
      throw new Error(
        "This skill changed remotely. Compare " +
          key +
          " and pass --trust-revision " +
          head,
      );
    }
  }
  const tmp = fs.mkdtempSync(path.join(data(), "publish-"));
  try {
    git(
      data(),
      "clone",
      "--config",
      "core.autocrlf=false",
      "--no-checkout",
      "--",
      cache(),
      tmp,
    );
    git(tmp, "checkout", "--detach", head);
    const dir = ".agents/skills/" + name;
    const source = safe(tmp, dir);
    if (argv.restore) {
      const revision = String(argv.revision ?? "");
      if (revision.length !== head.length || !/^[a-f0-9]+$/.test(revision))
        throw new Error("Select a full historical commit ID.");
      git(tmp, "merge-base", "--is-ancestor", revision, head);
      // Git restores a missing path by deleting it. Only restore a recorded skill.
      const entry = git(tmp, "ls-tree", revision, "--", dir + "/SKILL.md");
      if (!/^100(?:644|755) blob /.test(entry))
        throw new Error("This revision does not contain " + dir + "/SKILL.md. Choose a different commit.");
      git(
        tmp,
        "restore",
        "--source=" + revision,
        "--staged",
        "--worktree",
        "--",
        dir,
      );
    } else {
      const local = filesAt(
        os.homedir(),
        (skillDirectory(target, cache())) + "/" + name,
      );
      if (
        !local.has("SKILL.md") &&
        !Object.prototype.hasOwnProperty.call(state.base, key)
      )
        throw new Error("Missing local skill.");
      if (
        !fs.existsSync(source) &&
        Object.prototype.hasOwnProperty.call(state.base, key)
      )
        throw new Error(
          "This skill is inherited; edit its owning Preset or Capability source.",
        );
      fs.rmSync(source, { recursive: true, force: true });
      if (local.has("SKILL.md"))
        await capture(os.homedir(), target, [name], tmp, false, cache());
      stagePublication(tmp, dir);
    }
    if (!git(tmp, "diff", "--cached", "--name-only")) {
      process.stdout.write("Already published.\n");
      return;
    }
    process.stdout.write(git(tmp, "diff", "--cached", "--stat") + "\n");
    if (argv["dry-run"]) return;
    const preview = fs.mkdtempSync(path.join(data(), "verify-publish-"));
    try {
      git(tmp, "commit", "-m", (argv.restore ? "Restore " : "Update ") + name);
      if (fs.existsSync(path.join(tmp, "package-lock.json"))) installDependencies(tmp);
      render(state, preview, tmp);
      if (!argv.restore) {
        const relative = (skillDirectory(target, cache())) + "/" + name;
        const expected = filesAt(os.homedir(), relative),
          actual = filesAt(preview, relative);
        if (!equivalentSkills(expected, actual))
          throw new Error(
            "Publication would change or lose skill files. Review its owning source.",
          );
      }
    } finally {
      fs.rmSync(preview, { recursive: true, force: true });
    }
    if (!path.isAbsolute(state.source)) {
      const slug = state.source
        .replace(/^(?:https:\/\/github\.com\/|git@github\.com:)/, "")
        .replace(/\/?$/, "")
        .replace(/\.git$/, "");
      const visibility = execFileSync(
        "gh",
        [
          "repo",
          "view",
          "github.com/" + slug,
          "--json",
          "visibility",
          "--jq",
          ".visibility",
        ],
        {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          timeout: 60_000,
          windowsHide: true,
        },
      ).trim();
      if (visibility !== "PRIVATE")
        throw new Error(
          "Publishing personal skills requires a private GitHub repository.",
        );
    }
    await transfer(tmp, "push", [
      state.source,
      "HEAD:refs/heads/" + state.branch,
    ]);
    state.status = "Published " + name + "; receive to verify";
    save(state);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
