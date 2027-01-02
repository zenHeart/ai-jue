import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  applyExecution,
  equivalentMarkdown,
  hashArtifactContent,
  resolvePathWithinRoot,
  type ApplyScope,
  type Adapter,
  type ArtifactChange,
} from "ai-jue-core";
import { adapterPackageName, loadAdapterCatalog, resolveAdapterAlias, type AdapterCatalog } from "../adapter-discovery";
import { loadConfig } from "../config";
import { assertCommitted, lockedPackages } from "../frozen";
import { CONFIG_FILE } from "../paths";
import { BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap } from "../builtin-adapter-bootstrap";
import {
  CanonicalWriteConflictError,
  writeCanonicalDocument,
} from "../canonical-writer";

export type Target = string;

/** Resolve the same declared layout used by inventory, without probing a dummy skill. */
export function skillDirectory(
  target: Target, baseDir: string, scope: ApplyScope = "user",
  composition?: readonly BuiltinAdapterBootstrap[],
): string {
  return selectedPersonalSyncSource(target, baseDir, scope, composition).directory;
}

function flatSkillDirectory(adapter: Adapter, scope: ApplyScope, target: string): string {
  const layout = adapter.metadata?.skillRoots;
  const dir = layout?.[scope];
  if (!dir || layout.categorized) throw new Error("Expected a flat skill directory for " + target);
  return dir;
}

/** Resolve only within an already selected, trusted catalog; never load a
 * package from a target token or conflate identities that share a root. */
export function resolvePersonalSyncTarget(catalog: AdapterCatalog, target: string, scope: ApplyScope = "user") {
  const adapter = catalog.resolveAdapter(target);
  const selection = catalog.canonicalSelection(target);
  if (!adapter || !selection) throw new Error("Unknown selected Adapter: " + target);
  if (!adapter.supportedScopes?.includes(scope))
    throw new Error("Adapter does not support " + scope + " scope: " + adapter.id);
  if (adapter.capabilities.skills === "unsupported")
    throw new Error("Adapter does not support skills: " + adapter.id);
  return { id: adapter.id, selection, directory: flatSkillDirectory(adapter, scope, adapter.id) };
}

/** The reviewed checkout, not the caller's default Host, owns frozen selection. */
export async function loadFrozenPersonalSyncCatalog(repo: string): Promise<AdapterCatalog> {
  const root = fs.realpathSync(repo);
  assertCommitted(root, path.join(root, CONFIG_FILE));
  const config = await loadConfig(root);
  if (!config.extensions?.length) throw new Error("Declare the required npm packages in extensions before frozen sync.");
  return loadLockedPersonalSyncCatalog(root, config.extensions.map(adapterPackageName));
}

/** Reopen only packages reported by the isolated render, without evaluating config in the parent. */
export function loadLockedPersonalSyncCatalog(repo: string, packages: readonly string[]): AdapterCatalog {
  const root = fs.realpathSync(repo);
  return loadAdapterCatalog(packages, root, { checkPackage: lockedPackages(root) });
}

export interface FrozenRenderReport {
  packages: string[];
  directories: Record<string, string>;
}

const RENDER_REPORT = "JUE_FROZEN_CATALOG=";
export function frozenRenderReport(catalog: AdapterCatalog, targets: readonly string[]): FrozenRenderReport {
  return { packages: catalog.packageNames(), directories: Object.fromEntries(
    targets.map(target => [target, resolveFrozenPersonalSyncTarget(catalog, target).directory]),
  ) };
}
export function formatFrozenRenderReport(report: FrozenRenderReport): string {
  return RENDER_REPORT + JSON.stringify(report);
}
/** The child must report exactly the enrolled target identities. Never infer roots from aliases. */
export function parseFrozenRenderReport(output: string, targets: readonly string[]): FrozenRenderReport {
  const reports = output.split(/\r?\n/).filter(line => line.startsWith(RENDER_REPORT));
  if (reports.length !== 1) throw new Error("Missing or ambiguous frozen render catalog report.");
  let report: FrozenRenderReport;
  try { report = JSON.parse(reports[0].slice(RENDER_REPORT.length)); }
  catch { throw new Error("Invalid frozen render catalog report."); }
  if (!report || !Array.isArray(report.packages) || !report.packages.length ||
      !report.packages.every(name => typeof name === "string" && name.trim() === name && name.length > 0) ||
      new Set(report.packages).size !== report.packages.length ||
      !report.directories || typeof report.directories !== "object" || Array.isArray(report.directories) ||
      Object.keys(report.directories).length !== targets.length ||
      targets.some(target => !Object.prototype.hasOwnProperty.call(report.directories, target) ||
        typeof report.directories[target] !== "string" || !report.directories[target] ||
        !report.packages.includes(adapterPackageName(target))))
    throw new Error("Frozen render catalog does not match bound Adapter identities.");
  return report;
}

/** A child report alone is not file authority. Recheck only enrolled packages against the lock. */
export function verifyFrozenRenderCatalog(repo: string, targets: readonly string[], report: FrozenRenderReport): AdapterCatalog {
  const catalog = loadLockedPersonalSyncCatalog(repo, [...new Set(targets.map(adapterPackageName))]);
  for (const target of targets) {
    if (resolveFrozenPersonalSyncTarget(catalog, target).directory !== report.directories[target])
      throw new Error("Frozen Adapter layout changed after render.");
  }
  return catalog;
}

/** Persisted identities cannot silently migrate through an alias. */
export function resolveFrozenPersonalSyncTarget(catalog: AdapterCatalog, target: string, scope: ApplyScope = "user") {
  const resolved = resolvePersonalSyncTarget(catalog, target, scope);
  if (resolved.selection !== target) throw new Error("Expected canonical bound Adapter identity: " + target);
  return { ...resolved, adapter: catalog.resolveAdapter(target)! };
}

/** Use the caller's Host selection before loading any package, including for
 * capture. An explicit empty selection must never fall back to defaults. */
export function selectedPersonalSyncSource(
  target: string, baseDir: string, scope: ApplyScope = "user",
  composition: readonly BuiltinAdapterBootstrap[] = BUILTIN_ADAPTER_BOOTSTRAP,
) {
  const selection = resolveAdapterAlias(target, baseDir, composition);
  const packageName = adapterPackageName(selection);
  if (!composition.some(entry => entry.packageName === packageName))
    throw new Error("Unknown selected Adapter: " + selection);
  const catalog = loadAdapterCatalog([packageName], baseDir);
  const resolved = resolvePersonalSyncTarget(catalog, selection, scope);
  const adapter = catalog.resolveAdapter(resolved.selection);
  if (!adapter) throw new Error("Unknown selected Adapter: " + selection);
  const entry = catalog.entries.find(candidate => candidate.adapters.includes(adapter));
  if (!entry) throw new Error("Missing selected Adapter package: " + selection);
  return { ...resolved, adapter, packageName: entry.packageName, packageDir: entry.packageDir };
}

export type Files = Map<string, Buffer>;
export type Fingerprints = Record<string, string>;

/** Resolve a new binding through its explicit Host, never a physical-root alias. */
export function targetName(value: string, baseDir: string,
  composition?: readonly BuiltinAdapterBootstrap[]): Target {
  return selectedPersonalSyncSource(value, baseDir, "user", composition).selection;
}
export function isSkillName(value: string): boolean {
  return /^[a-z0-9][a-z0-9_.-]*$/i.test(value) && !["constructor", "prototype"].includes(value);
}
export function skillName(value: string): string {
  if (!isSkillName(value)) throw new Error("Invalid skill name.");
  return value;
}
/** Decode a skill key without changing the identity of its explicitly bound Adapter. */
export function parseBoundSkillKey<T extends string>(
  key: string, targets: readonly T[],
): { target: T; name: string } {
  const separator = key.lastIndexOf("/");
  if (separator <= 0) throw new Error("Select a bound TARGET/NAME.");
  const target = targets.find((candidate) => candidate === key.slice(0, separator));
  if (!target) throw new Error("Select a bound TARGET/NAME.");
  return { target, name: skillName(key.slice(separator + 1)) };
}
/** Validate an explicitly selected operation key against its binding. */
export function selectedBoundSkillKey<T extends string>(
  key: string, targets: readonly T[], selected: readonly string[],
): { target: T; name: string } {
  const resolved = parseBoundSkillKey(key, targets);
  if (selected.length && !selected.includes(resolved.name))
    throw new Error("Skill is outside device selection.");
  return resolved;
}
export function safe(root: string, relative: string): string {
  return resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
}
export function skillNames(home: string, relative: string): string[] {
  const root = safe(home, relative);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(path.join(root, entry.name, "SKILL.md")),
    )
    .map((entry) => entry.name)
    .sort();
}
export function filesAt(root: string, relative: string): Files {
  const files: Files = new Map();
  const dir = safe(root, relative);
  if (!fs.existsSync(dir)) return files;
  function visit(prefix: string): void {
    for (const entry of fs.readdirSync(path.join(dir, prefix), {
      withFileTypes: true,
    })) {
      const name = prefix ? prefix + "/" + entry.name : entry.name;
      const file = safe(root, relative + "/" + name);
      if (entry.isDirectory()) visit(name);
      else if (entry.isFile()) files.set(name, fs.readFileSync(file));
      else throw new Error("Unsupported file in skill: " + name);
    }
  }
  visit("");
  return files;
}
/** Preserve local formatting when the declared metadata, body and attachment bytes match. */
export function equivalentSkills(left: Files, right: Files): boolean {
  if (left.size !== right.size) return false;
  for (const [name, bytes] of left) {
    const other = right.get(name);
    if (!other) return false;
    if (!bytes.equals(other) && (name !== "SKILL.md" || !equivalentMarkdown(bytes.toString(), other.toString())))
      return false;
  }
  return true;
}
export function hashes(files: Files): Fingerprints {
  return Object.fromEntries(
    [...files]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, bytes]) => [name, hashArtifactContent(bytes)]),
  );
}
export function equal(a: Fingerprints, b: Fingerprints): boolean {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => a[key] === b[key])
  );
}
export function planFiles(
  relative: string,
  local: Files,
  desired: Files,
): ArtifactChange[] {
  const changes: ArtifactChange[] = [];
  for (const file of new Set([...local.keys(), ...desired.keys()])) {
    const before = local.get(file),
      after = desired.get(file);
    if (before && after && before.equals(after)) continue;
    changes.push({
      path: relative + "/" + file,
      target: "personal-skills",
      scope: "user",
      kind: after ? (before ? "update" : "create") : "delete",
      ownership: "full",
      content: after && {
        content: after.toString("base64"),
        encoding: "base64",
      },
      beforeHash: before ? hashArtifactContent(before) : null,
      afterHash: after ? hashArtifactContent(after) : null,
      risk: "low",
      requiresApproval: false,
      atomicState: "planned",
    });
  }
  return changes;
}
export function installFiles(home: string, changes: ArtifactChange[]): void {
  const result = applyExecution(home, changes, { expectedScope: "user" });
  if (!["applied", "no-change"].includes(result.status))
    throw new Error(
      "Skill transaction: " + result.status + " " + (result.error ?? ""),
    );
}

/** Read only explicitly selected skills. Other user files, including MCP credentials, stay outside Adapter discovery. */
export async function capture(
  home: string,
  target: string,
  names: string[],
  cwd: string,
  dryRun: boolean,
  adapterRoot = cwd,
  scope: ApplyScope = "user",
  composition?: readonly BuiltinAdapterBootstrap[],
  frozenCatalog?: AdapterCatalog,
) {
  const { directory: relative, adapter } = frozenCatalog
    ? resolveFrozenPersonalSyncTarget(frozenCatalog, target, scope)
    : selectedPersonalSyncSource(target, adapterRoot, scope, composition);
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "jue-capture-"));
  try {
    for (const raw of names) {
      const dir = relative + "/" + skillName(raw);
      const files = filesAt(home, dir);
      if (!files.has("SKILL.md")) throw new Error("Missing skill: " + raw);
      for (const [name, data] of files) {
        if (
          /(?:^|\/)(?:\.env(?:\..*)?|node_modules|\.git|id_rsa|id_ed25519)(?:\/|$)/i.test(
            name,
          )
        )
          throw new Error(
            "Excluded machine-local file in selected skill: " + name,
          );
        if (
          /(?:\/(?:Users|home)\/[^/\s]+\/|[a-z]:[\\/]Users[\\/][^\\/\s]+[\\/])/i.test(
            data.toString("utf8"),
          )
        )
          throw new Error(
            "Replace the machine-specific home path in " +
              name +
              " before publishing.",
          );
        const file = safe(stage, dir + "/" + name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
      }
    }
    const doc = await adapter.read({
      artifactRoot: stage,
      scope,
      artifactKind: "project",
    });
    if (
      names.some(
        (name) => !Object.prototype.hasOwnProperty.call(doc.skills ?? {}, name),
      )
    )
      throw new Error("Incomplete Adapter read.");
    // The selected source is trusted to parse, not to expand the user's
    // explicit capture selection. Reject surplus results before planning writes.
    const selected = new Set(names);
    if (Object.keys(doc.skills ?? {}).some((name) => !selected.has(name)))
      throw new Error("Unexpected Adapter skill outside the selected capture.");
    const canonical = { skills: doc.skills };
    const preview = writeCanonicalDocument(canonical, cwd, {
      dryRun: true,
    });
    for (const name of names) {
      const existing = filesAt(cwd, ".agents/skills/" + name);
      if (!existing.size) continue;
      const prefix = ".agents/skills/" + name + "/";
      const desired = new Set(
        preview.files
          .filter((file) => file.path.startsWith(prefix))
          .map((file) => file.path.slice(prefix.length)),
      );
      for (const file of new Set([...existing.keys(), ...desired])) {
        if (existing.has(file) !== desired.has(file))
          preview.conflicts.push(prefix + file);
      }
    }
    if (dryRun) return preview;
    if (preview.conflicts.length)
      throw new CanonicalWriteConflictError(preview.conflicts);
    return writeCanonicalDocument(canonical, cwd);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
