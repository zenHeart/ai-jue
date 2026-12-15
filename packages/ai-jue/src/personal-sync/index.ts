import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { createRepository } from "./create-repository";
import { createHash, randomUUID } from "node:crypto";
import type { Arguments } from "yargs";
import {
  hashArtifactDirectory,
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
import { git, transfer } from "./git";
import { schedule } from "./schedule";

interface Binding {
  source: string;
  branch: string;
  targets: Target[];
  selected: string[];
  automatic: boolean;
  version?: string;
  lastApplied?: string;
  directories?: Record<string, string>;
  base: Record<string, Fingerprints>;
  status: string;
}
const data = () => path.join(os.homedir(), ".ai-jue", "sync");
const receiver = path.join(__dirname, "receive.js");
const cache = () => path.join(data(), "checkout");
const statePath = () => path.join(data(), "device.json");
function load(): Binding {
  if (!fs.existsSync(statePath()))
    throw new Error("Bind a repository with jue init --sync-repo first.");
  return JSON.parse(fs.readFileSync(statePath(), "utf8"));
}
function save(state: Binding): void {
  const tmp = statePath() + "." + randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, statePath());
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
async function exclusive(action: () => Promise<void>): Promise<void> {
  fs.mkdirSync(data(), { recursive: true, mode: 0o700 });
  const port =
    49152 +
    (createHash("sha256").update(data()).digest().readUInt16BE() % 16384);
  // The OS releases this loopback lock if the CLI is killed between file writes.
  const lock = createServer((socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => {
    lock.once("error", () =>
      reject(new Error("Personal sync is busy on this device. Retry shortly.")),
    );
    lock.listen({ host: "127.0.0.1", port, exclusive: true }, resolve);
  });
  try {
    await action();
  } finally {
    await new Promise<void>((resolve) => lock.close(() => resolve()));
  }
}
export async function bind(argv: Arguments): Promise<void> {
  await exclusive(async () => {
    const targets = list(argv.adapter).map(targetName);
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
        source,
        branch,
        targets,
        selected: argv["create-private"] ? [] : selected,
        automatic: false,
        base: {},
        status: "bound",
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
export function history(): { revision: string; label: string }[] {
  load();
  const ref = fs.existsSync(path.join(cache(), ".git", "FETCH_HEAD"))
    ? "FETCH_HEAD"
    : "refs/remotes/origin/" + load().branch;
  return git(cache(), "log", "-30", "--format=%H %s", ref)
    .split("\n")
    .map((line) => ({ revision: line.slice(0, 40), label: line.slice(41) }));
}
export function inspectSync(
  diagnostics: boolean,
): (Binding & { pending?: string[] }) | { status: string } {
  if (!fs.existsSync(statePath())) return { status: "disconnected" };
  const state = load();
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
): void {
  if (approval !== undefined && approval !== version)
    throw new Error("Remote revision changed. Preview again.");
  if (version === state.version || approval === version) return;
  if (state.version) {
    const changes = git(
      cache(),
      "diff",
      "--raw",
      "-z",
      "--no-renames",
      state.version,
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
        !/^\.ai\/skills\/[\w.-]+\/(?:SKILL\.md|references\/[\w./-]+\.md)$/.test(
          fields[i + 1],
        )
      ) {
        safeChanges = false;
        break;
      }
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
    if (safeChanges) return;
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
  const lock = path.join(cache(), "package-lock.json");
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
      const result = spawnSync(
        packageManagerExecutable("npm"),
        ["ci", "--ignore-scripts", "--no-audit", "--no-fund"],
        {
          ...packageManagerSpawnOptions(cache()),
          timeout: 180_000,
          windowsHide: true,
          stdio: "ignore",
        },
      );
      if (result.status !== 0)
        throw new Error("Locked dependency installation failed.");
      fs.writeFileSync(stamp, digest);
    }
  }
}
/** Materialize into an empty home. Only enrolled skill files can enter the real user transaction. */
function render(state: Binding, home: string, repo = cache()): void {
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "render.js"), ...state.targets],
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
): Promise<void> {
  const changes: ArtifactChange[] = [],
    pending: string[] = [],
    conflicts: string[] = [];
  if (argv["accept-remote"] && argv["trust-revision"] !== version)
    throw new Error(
      "Compare the remote skill, then select its exact --trust-revision " +
        version,
    );
  let resolved = false;
  const next: Binding["base"] = { ...state.base };
  const directories: Record<string, string> = {};
  for (const target of state.targets) {
    const relative = await skillDirectory(target, cache());
    directories[target] = relative;
    const names = new Set([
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
      if (
        !equal(current, original) &&
        !equal(current, desired) &&
        argv["accept-remote"] !== key
      ) {
        if (equal(desired, original)) pending.push(key);
        else conflicts.push(key);
        continue;
      }
      if (argv["accept-remote"] === key) resolved = true;
      changes.push(...planFiles(dir, local, remote));
      if (remote.size) next[key] = desired;
      else delete next[key];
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
  if (argv["accept-remote"] && !resolved)
    throw new Error("Selected skill was not found.");
  if (conflicts.length && !resolved)
    throw new Error(
      "Conflict: " +
        conflicts.join(", ") +
        ". Review local and incoming skills; select --accept-remote TARGET/NAME or publish the reviewed local version.",
    );
  if (argv["dry-run"]) return;
  const updated: Binding = {
    ...state,
    version: conflicts.length ? state.version : version,
    lastApplied: new Date().toISOString(),
    base: next,
    directories,
    status: conflicts.length
      ? "Unresolved: " + conflicts.join(", ")
      : pending.length
        ? "Local changes: " + pending.join(", ")
        : "Current; native discovery unconfirmed",
  };
  transact(data(), state, updated, changes, save);
  if (conflicts.length) process.exitCode = 3;
}
export async function sync(argv: Arguments): Promise<void> {
  load();
  await exclusive(async () => {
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
        if (state.automatic)
          throw new Error("Turn off automatic receive before undo.");
        return undo(data(), state, save);
      }
      if (argv.disconnect || argv.automatic !== undefined) {
        if (argv.automatic === "on" && !state.version)
          throw new Error(
            "Receive a reviewed revision before enabling automatic updates.",
          );
        const enable = !argv.disconnect && argv.automatic === "on";
        if (enable !== state.automatic) schedule(enable, receiver, data());
        state.automatic = enable;
        save(state);
        if (argv.disconnect) {
          fs.rmSync(cache(), { recursive: true, force: true });
          fs.rmSync(path.join(data(), "installed"), { force: true });
          for (const name of ["backup.json", "rendered", "rendered-version"])
            fs.rmSync(path.join(data(), name), {
              recursive: true,
              force: true,
            });
          fs.unlinkSync(statePath());
        }
        return;
      }
      const version = await incoming(state);
      assertTrusted(state, version, argv["trust-revision"]);
      checkout(version);
      const stage = path.join(data(), "rendered");
      const stamp = path.join(data(), "rendered-version");
      if (
        !fs.existsSync(stamp) ||
        !fs.existsSync(stage) ||
        fs.readFileSync(stamp, "utf8") !==
          version + ":" + hashArtifactDirectory(stage)
      ) {
        const candidate = fs.mkdtempSync(path.join(data(), "render-"));
        try {
          render(state, candidate);
          fs.rmSync(stage, { recursive: true, force: true });
          fs.renameSync(candidate, stage);
          fs.writeFileSync(stamp, version + ":" + hashArtifactDirectory(stage));
        } finally {
          fs.rmSync(candidate, { recursive: true, force: true });
        }
      }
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
          (await skillDirectory(target, cache())) + "/" + skillName(name);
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
      await receive(state, stage, argv, version);
    } catch (error) {
      if (!argv["dry-run"] && !argv.compare) {
        state.status = (error as Error).message;
        save(state);
      }
      throw error;
    }
  });
}

/** Stage a single reviewed canonical skill in a disposable checkout, so a rejected push leaves user and cache files intact. */
async function publish(
  state: Binding,
  head: string,
  argv: Arguments,
  stage: string,
): Promise<void> {
  const key = String(argv.publish ?? argv.restore);
  const parts = key.split("/");
  if (parts.length !== 2) throw new Error("Select TARGET/NAME.");
  const target = targetName(parts[0]),
    name = skillName(parts[1]);
  if (
    !state.targets.includes(target) ||
    (state.selected.length && !state.selected.includes(name))
  )
    throw new Error("Skill is outside device selection.");
  if (state.version !== head && argv["trust-revision"] !== head) {
    const relative = (await skillDirectory(target, cache())) + "/" + name;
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
    const dir = ".ai/skills/" + name;
    const source = safe(tmp, dir);
    if (argv.restore) {
      const revision = String(argv.revision ?? "");
      if (!/^[a-f0-9]{40,64}$/.test(revision))
        throw new Error("Select a full historical commit ID.");
      git(tmp, "merge-base", "--is-ancestor", revision, head);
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
        (await skillDirectory(target, cache())) + "/" + name,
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
      git(tmp, "add", "-A", "--", dir);
    }
    if (!git(tmp, "diff", "--cached", "--name-only")) {
      process.stdout.write("Already published.\n");
      return;
    }
    process.stdout.write(git(tmp, "diff", "--cached", "--stat") + "\n");
    if (argv["dry-run"]) return;
    const preview = fs.mkdtempSync(path.join(data(), "verify-publish-"));
    try {
      // The temporary checkout contains the same dependency lock as the fetched head.
      const modules = path.join(cache(), "node_modules");
      if (fs.existsSync(modules))
        fs.symlinkSync(modules, path.join(tmp, "node_modules"), "junction");
      render(state, preview, tmp);
      if (!argv.restore) {
        const relative = (await skillDirectory(target, cache())) + "/" + name;
        const expected = filesAt(os.homedir(), relative),
          actual = filesAt(preview, relative);
        const sameAttachments = (files: typeof actual) =>
          hashes(new Map([...files].filter(([file]) => file !== "SKILL.md")));
        if (
          expected.has("SKILL.md") !== actual.has("SKILL.md") ||
          !equal(sameAttachments(expected), sameAttachments(actual))
        )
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
    git(tmp, "commit", "-m", (argv.restore ? "Restore " : "Update ") + name);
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
