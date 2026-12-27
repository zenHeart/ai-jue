import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHmac, randomBytes } from "node:crypto";
import { hashArtifactContent, type ApplyScope, type ArtifactChange } from "ai-jue-core";
import { t } from "./i18n";
import { isProjectMarkdown, projectRuntime, userRuntime } from "./paths";
import type { BuiltinAdapterBootstrap } from "./builtin-adapter-bootstrap";
import { equal, filesAt, hashes, planFiles, safe, type Fingerprints } from "./personal-sync/skills";

export interface Registration {
  writers?: Record<string, string>;
  detached?: { consumer: string; token: string };
}

export interface Receipt extends Registration {
  source: string;
  provider?: string;
  files: Fingerprints;
  skill?: boolean;
  consumers?: string[];
  writer?: string;
  retired?: boolean;
  lastMove?: string;
}

/** A project may contain committed state. Only this user's private runtime can
 * authenticate the exact worktree, receipt path and bytes previously written. */
function signature(key: string, file: string, data: string): string {
  return createHmac("sha256", key).update(file).update("\0").update(data).digest("hex");
}

function initialized(root: string, marker: string, expected?: string): string | undefined {
  const file = safe(root, marker);
  if (fs.existsSync(file)) {
    const value = fs.readFileSync(file, "utf8").trim();
    if (/^[a-f0-9]{64}$/.test(value) && (!expected || value === expected)) return value;
    throw new Error("Untrusted runtime binding. Choose an empty runtime directory.");
  }
  if (fs.existsSync(root) && fs.readdirSync(root).length)
    throw new Error("Runtime directory is already occupied. Choose an empty directory.");
}

/** A read-only operation never enrolls a runtime or creates a signing key. */
export function ensureUserRuntime(home = os.homedir(), create = false,
  composition: readonly BuiltinAdapterBootstrap[] = []) {
  const root = userRuntime(home, undefined, composition);
  let key = initialized(root, "device.key");
  if (!key && create) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    key = randomBytes(32).toString("hex");
    fs.writeFileSync(safe(root, "device.key"), key, { mode: 0o600, flag: "wx" });
  }
  return { root, key };
}

/** Bind local authorization to the device, user home, purpose and runtime path.
 * A copied checkpoint must never authorize recovery into a different home. */
function stateSignature(file: string, data: string): string {
  const home = os.homedir();
  const { key } = ensureUserRuntime(home);
  if (!key) throw new Error("Missing device key. Review the local runtime.");
  return signature(key, home + "\0" + file, data);
}

export function writeDeviceState(file: string, value: unknown): void {
  const data = JSON.stringify(value);
  const content = JSON.stringify({ data, mac: stateSignature(file, data) });
  const tmp = file + "." + randomBytes(16).toString("hex");
  fs.writeFileSync(tmp, content, { mode: 0o600, flag: "wx" });
  try {
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function readDeviceState<T>(file: string): T {
  const { data, mac } = JSON.parse(fs.readFileSync(file, "utf8"));
  if (typeof data !== "string" || mac !== stateSignature(file, data))
    throw new Error("Untrusted device state. Review the local runtime before continuing.");
  return JSON.parse(data);
}

export interface OwnershipOptions {
  home: string;
  runtimeDir?: string;
  composition?: readonly BuiltinAdapterBootstrap[];
  source: string;
  provider?: string;
  consumers?: Map<string, string[]>;
  writers?: Map<string, string>;
  authored?: ReadonlyMap<string, string>;
  basePreset?: boolean;
  writer?: string;
}

/** Keep receipts per physical asset so overlapping Adapters share one baseline. */
export function ownership(root: string, scope: ApplyScope, options: OwnershipOptions) {
  const user = userRuntime(options.home, undefined, options.composition);
  const runtime = scope === "user" ? user : projectRuntime(root, options.runtimeDir, options.home, options.composition);
  const receiptPath = (dir: string) => safe(runtime, "receipts/" + hashArtifactContent(dir) + ".json");
  function keyFor(create: boolean) {
    const { key } = ensureUserRuntime(options.home, create, options.composition);
    if (scope === "project") {
      const file = safe(runtime, "project");
      const token = key && signature(key, file, root);
      const existing = initialized(runtime, "project", token);
      if (existing && !key) throw new Error("Missing device key. Review this project runtime.");
      if (!existing && token && create) {
        fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
        fs.writeFileSync(file, token, { mode: 0o600, flag: "wx" });
        fs.writeFileSync(safe(runtime, ".gitignore"), "*\n", { flag: "wx" });
      }
    }
    return key;
  }
  function read<T = Receipt>(dir: string, bytes?: Buffer): T | undefined {
    const file = receiptPath(dir);
    if (!fs.existsSync(file)) return;
    const key = keyFor(false);
    const { data, mac } = JSON.parse(bytes?.toString("utf8") ?? fs.readFileSync(file, "utf8"));
    if (!key || typeof data !== "string" || signature(key, file, data) !== mac)
      throw new Error("Untrusted asset baseline for " + dir);
    return JSON.parse(data);
  }
  /** Plan signed state against the very bytes checked during authorization. */
  function snapshot<T>(id: string) {
    const file = receiptPath(id);
    const bytes = fs.existsSync(file) ? fs.readFileSync(file) : undefined;
    const prior = bytes && read<T>(id, bytes);
    function update(value: T): ArtifactChange {
      const data = JSON.stringify(value);
      const content = JSON.stringify({ data, mac: signature(keyFor(true)!, file, data) });
      return {
        path: path.relative(runtime, file), scope, target: "jue", ownership: "full",
        kind: bytes ? "update" : "create", content, risk: "low", requiresApproval: false,
        atomicState: "planned", afterHash: hashArtifactContent(content),
        beforeHash: bytes ? hashArtifactContent(bytes) : null,
      };
    }
    return { prior, update };
  }
  function fingerprints(dir: string): Fingerprints {
    if (!isProjectMarkdown(dir)) return hashes(filesAt(root, dir));
    const file = safe(root, dir);
    return fs.existsSync(file) ? { ".": hashArtifactContent(fs.readFileSync(file)) } : {};
  }
  function generated(dir: string, verify = false): boolean {
    const receipt = read(dir);
    if (receipt && verify && !equal(receipt.files, fingerprints(dir)))
      throw new Error("Generated asset changed locally: " + dir);
    return Boolean(receipt);
  }
  /** A missing selection never authorizes deletion. Inspect bytes only for authenticated copies. */
  function retained(dir: string, hasCommands: boolean) {
    const prior = read(dir);
    // Older records can include commands projected as skills without identifying their origin.
    if (!prior || prior.source !== options.source || !(prior.skill ?? !hasCommands)) return;
    try {
      return { status: equal(prior.files, fingerprints(dir)) ? "unchanged" : "modified", consumers: prior.consumers };
    } catch {
      return { status: "unverified", consumers: prior.consumers };
    }
  }
  const backups: ArtifactChange[] = [];
  const removals: ArtifactChange[] = [];
  // Only the signed 3.1 starter layout qualifies. Dotted names in other skills are independent files.
  function archiveStarter(dir: string, previous: Fingerprints, files: Fingerprints, expected: Set<string>) {
    const names = ["extract", "preset", "reuse", "sync"];
    if (expected.size !== names.length + 1 || !expected.has("SKILL.md") ||
        !names.every(name => expected.has("references/" + name + ".md"))) return;
    const retired = names.map(name => "references/" + name + ".en.md");
    const layout = [...expected, ...retired];
    if (Object.keys(previous).length !== layout.length || !layout.every(file => previous[file])) return;
    const dest = "backups/starter/" + hashArtifactContent(JSON.stringify(previous));
    const originals = new Map(retired.map(file => {
      const bytes = fs.readFileSync(safe(root, dir + "/" + file));
      if (hashArtifactContent(bytes) !== previous[file] || files[file] !== previous[file])
        throw new Error("Asset changed during upgrade: " + file);
      const backup = safe(runtime, dest + "/" + file);
      if (fs.existsSync(backup) && (!fs.lstatSync(backup).isFile() || !fs.readFileSync(backup).equals(bytes)))
        throw new Error("Starter backup conflict: " + backup);
      return [file, bytes] as const;
    }));
    const scoped = (item: ArtifactChange) => ({ ...item, scope, target: "jue" });
    backups.push(...planFiles(dest, new Map(), originals).map(scoped));
    removals.push(...planFiles(dir, originals, new Map()).map(scoped));
    for (const file of retired) delete files[file];
  }
  function plan(dir: string, changes: ArtifactChange[], preview: boolean, expected?: Set<string>): ArtifactChange | undefined {
    const { prior, update } = snapshot<Receipt>(dir);
    if (prior?.retired) throw new Error("Restore the retired copy before applying " + dir);
    if (prior && prior.source !== options.source && (options.provider || prior.provider)) {
      const label = (value?: string) => value && /^(@[\w.-]+\/)?[\w.-]+#[\w.-]+$/.test(value)
        ? value : t("commands.apply.unknown_provider");
      throw new Error(t("commands.apply.source_conflict", {
        dir, previous: label(prior.provider), current: label(options.provider),
      }));
    }
    const files = fingerprints(dir);
    const complete = () => !expected || (Object.keys(files).length === expected.size &&
      [...expected].every(name => Object.prototype.hasOwnProperty.call(files, name)));
    if (!prior && !changes.length && complete()) return;
    if (prior ? !equal(files, prior.files) || prior.source !== options.source : Object.keys(files).length)
      throw new Error(isProjectMarkdown(dir)
        ? "Project file conflict at " + dir + ". Compare local edits and source before updating."
        : "Skill conflict at " + dir + ". Compare local edits, attachments and source before updating.");

    for (const change of changes) {
      const file = change.path === dir ? "." : change.path.slice(dir.length + 1);
      if (!change.afterHash || (files[file] ?? null) !== change.beforeHash)
        throw new Error("Asset changed during planning: " + change.path);
      files[file] = change.afterHash;
    }
    const incomplete = !complete();
    if (prior && expected && (options.source === "jue-preset-base" || options.basePreset) && dir.endsWith("/jue") && incomplete)
      archiveStarter(dir, prior.files, files, expected);
    if (!complete()) throw new Error("Skill conflict at " + dir + ". Compare the complete attachment list.");
    const selected = options.consumers?.get(dir);
    const consumers = selected ? [...new Set([...prior?.consumers ?? [], ...selected])].sort() : prior?.consumers;
    if ((changes.length || incomplete) && prior?.consumers?.some(id => !selected?.includes(id)))
      throw new Error(t("commands.apply.output_conflict", { dir, users: prior.consumers.join(", ") }));
    const writers = consumers && consumers.length > 1 && consumers.every(id => selected?.includes(id) && options.writers?.has(id))
      ? Object.fromEntries(consumers.map(id => [id, options.writers!.get(id)!])) : prior?.writers;
    const enroll = selected && prior && (consumers!.length !== (prior.consumers?.length ?? 0) ||
      JSON.stringify(writers) !== JSON.stringify(prior.writers));
    if (preview || (!changes.length && !incomplete && !enroll)) return;
    return update({ writers, detached: prior?.detached, source: options.source, provider: options.provider, skill: Boolean(expected),
      writer: !changes.length ? prior?.writer : expected ? options.writer : undefined, consumers, files });
  }
  /** Only an authenticated full skill written by this provider may change location. */
  function movable(dir: string) {
    const file = receiptPath(dir);
    if (!fs.existsSync(file)) throw new Error(t("commands.apply.move_blocked", { dir }));
    const original = fs.readFileSync(file);
    const prior = read(dir, original);
    if (!prior?.skill || prior.detached || !options.writer || prior.writer !== options.writer || prior.source !== options.source)
      throw new Error(t("commands.apply.move_blocked", { dir }));
    const digest = hashArtifactContent(original);
    function commit(retired: boolean, lastMove: string) {
      const key = keyFor(false);
      if (!key) throw new Error("Missing local asset record.");
      const data = JSON.stringify({ ...prior, retired, lastMove });
      const tmp = file + "." + randomBytes(16).toString("hex");
      fs.writeFileSync(tmp, JSON.stringify({ data, mac: signature(key, file, data) }), { mode: 0o600, flag: "wx" });
      try {
        if (!fs.readFileSync(receiptPath(dir)).equals(original)) throw new Error("Asset record changed: " + dir);
        fs.renameSync(tmp, file);
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    }
    return { prior, digest, commit };
  }
  return { runtime, snapshot, generated, retained, plan, backups, removals, movable };
}
