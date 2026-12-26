import fs from "node:fs";
import path from "node:path";
import { hashArtifactContent, isWithinRoot, type Adapter, type WriteContext } from "ai-jue-core";
import { adapterPackageName } from "./adapter-discovery";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "./builtin-adapter-bootstrap";
import type { MergedConfig } from "./config";
import { resolveExtensionPackage } from "./extension-loader";
import { t } from "./i18n";
import { logger } from "./logger";
import { ownership, type OwnershipOptions } from "./ownership";
import { userRuntime } from "./paths";
import { equal, filesAt, hashes, safe, skillName, type Fingerprints } from "./personal-sync/skills";

export interface AssetMove {
  detach?: string;
  output?: boolean;
  name: string;
  restore: boolean;
  confirm?: string;
  preview: boolean;
  check: boolean;
}

/** A sync restore publishes history. Never route a local move into that workflow. */
export function parseMove(argv: Record<string, unknown>): AssetMove | undefined {
  const actions = ["retire-skill", "restore-skill", "retire-output", "restore-output", "shared-asset"].filter(k => argv[k] !== undefined);
  const [action] = actions;
  const confirm = argv["confirm-plan"];
  const detach = argv["detach-consumer"];
  if ((action === "shared-asset") !== (detach !== undefined) ||
      (detach !== undefined && (typeof detach !== "string" || !detach || argv.from)))
    throw new Error("Pair --detach-consumer and --shared-asset with a full preset.");
  if (!action && confirm === undefined) return;
  const value = argv[action];
  if (actions.length !== 1 || typeof value !== "string" ||
      !argv.scope || (confirm !== undefined && typeof confirm !== "string") ||
      ["all", "sync", "watch", "skill", "base-skills", "artifact", "skip-unsupported"].some(key => argv[key]))
    throw new Error("Select one move, one Adapter and an explicit scope.");
  const output = action.endsWith("-output") || action === "shared-asset";
  if (output && !/^[a-f0-9]{16}$/.test(value)) throw new Error("Use the output ID from --dry-run.");
  return {
    detach: detach as string | undefined, name: output ? value : skillName(value), output, restore: action.startsWith("restore-"),
    confirm: confirm as string | undefined, preview: Boolean(argv["dry-run"]), check: Boolean(argv.check),
  };
}

/** Record authority only for a dedicated native layout. Shared and unclassified
 * roots remain report-only, even when just one consumer was selected today. */
export function dedicatedWriter(
  adapter: Adapter, context: WriteContext, selection?: string, baseDir?: string, extensions?: string[],
): string | undefined {
  const root = adapter.metadata?.skillRoots?.[context.scope];
  if (!selection || !root || adapter.metadata?.skillRoots?.categorized ||
      !["project", "workspace"].includes(context.artifactKind ?? "project") || root === ".agents/skills") return;
  const users = BUILTIN_ADAPTER_BOOTSTRAP.filter(entry => entry.skillRoots.some(layout => layout[context.scope] === root));
  if (users.length !== 1 || !users[0].aliases.includes(adapter.id)) return;
  const provider = resolveExtensionPackage(adapterPackageName(selection), baseDir);
  if (provider.name !== users[0].packageName) return;
  for (const entry of extensions ?? []) {
    const name = resolveExtensionPackage(adapterPackageName(entry), baseDir).name;
    if (!BUILTIN_ADAPTER_BOOTSTRAP.some(item => item.packageName === name)) return;
  }
  return hashArtifactContent(JSON.stringify([provider.name, fs.realpathSync(provider.packageDir), adapter.id, context.scope, root]));
}

function blocked(dir: string): never {
  throw new Error(t("commands.apply.move_blocked", { dir }));
}

/** Reject empty extra directories and hard links too. A byte-only file list
 * cannot prove these extra entries belong to the original projection. */
export function verifySkill(root: string, dir: string, expected: Fingerprints) {
  const location = safe(root, dir);
  const stat = fs.lstatSync(location);
  if (!stat.isDirectory() || !expected["SKILL.md"]) blocked(dir);
  const names = Object.keys(expected);
  for (const entry of fs.readdirSync(location, { recursive: true, withFileTypes: true })) {
    const relative = path.relative(location, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
    const file = safe(root, dir + "/" + relative);
    if (entry.isDirectory() ? !names.some(name => name.startsWith(relative + "/"))
      : !entry.isFile() || fs.lstatSync(file).nlink !== 1) blocked(dir);
  }
  if (!equal(expected, hashes(filesAt(root, dir)))) blocked(dir);
  return [stat.dev, stat.ino, stat.birthtimeMs].join("/");
}

export function moveSkill(
  move: AssetMove,
  plan: Pick<WriteContext, "artifactRoot" | "scope"> & { adapter: Adapter; preserved?: ReadonlyMap<string, string> },
  config: MergedConfig, options: OwnershipOptions,
): number {
  const { artifactRoot: root, scope, adapter } = plan;
  const base = adapter.metadata?.skillRoots?.[scope];
  if (!base || !options.writer) blocked(move.name);
  const dir = base + "/" + move.name;
  const preserved = [...plan.preserved ?? []].sort(([a], [b]) => a.localeCompare(b));
  const requested = Object.keys(config.skills ?? {}).sort();
  if (!move.restore && (!requested.length || requested.includes(move.name) ||
      preserved.some(([file]) => file.split(path.sep).join("/").startsWith(dir + "/")))) blocked(dir);
  const store = ownership(root, scope, options);
  const { prior, digest, commit } = store.movable(dir);
  const runtime = userRuntime(options.home);
  if (scope === "project" && isWithinRoot(root, runtime)) blocked(dir);
  const backup = "backups/retired/" + hashArtifactContent(JSON.stringify([root, scope, dir]));
  const live = { root, dir }, saved = { root: runtime, dir: backup };
  const [from, to] = prior.retired ? [saved, live] : [live, saved];
  const src = () => safe(from.root, from.dir);
  const dest = () => safe(to.root, to.dir);
  const inspect = () => {
    if (!fs.existsSync(src()) || fs.existsSync(dest())) blocked(dir);
    return verifySkill(from.root, from.dir, prior.files);
  };
  const identity = inspect();
  const action = move.restore ? "--restore-skill" : "--retire-skill";
  if (Boolean(prior.retired) !== move.restore) {
    if (!prior.lastMove || move.confirm !== prior.lastMove) blocked(dir);
    logger.success(t("commands.apply.move_done", { action, dir }));
    return 0;
  }
  const token = hashArtifactContent(JSON.stringify([action, root, runtime, scope, dir, identity, digest,
    options.source, options.writer, requested, preserved]));
  logger.info(t("commands.apply.move_preview", {
    action, adapter: adapter.id, scope, dir, backup,
    source: options.provider ?? "config#" + hashArtifactContent(options.source).slice(0, 12),
  }));
  for (const file of Object.keys(prior.files).sort()) logger.log("  " + JSON.stringify(file));
  if (move.preview && !move.check) {
    logger.log("--confirm-plan " + token);
    return 0;
  }
  if (move.confirm !== token) throw new Error(t("commands.apply.move_confirm"));
  if (move.check) return 3;

  // A single same-volume rename preserves modes and never recursively deletes.
  // Revalidate before switching the signed state. Preserve both sides on a race.
  fs.mkdirSync(path.dirname(dest()), { recursive: true, mode: 0o700 });
  if (inspect() !== identity || store.movable(dir).digest !== digest) blocked(dir);
  try {
    fs.renameSync(src(), dest());
  } catch (error) {
    throw new Error("Could not move " + dir + ". Check filesystem and location (" + (error as NodeJS.ErrnoException).code + ").");
  }
  try {
    if (verifySkill(to.root, to.dir, prior.files) !== identity || fs.existsSync(src())) blocked(dir);
    commit(!move.restore, token);
  } catch (error) {
    if (!fs.existsSync(src()) && fs.existsSync(dest())) {
      const stat = fs.lstatSync(dest());
      if ([stat.dev, stat.ino, stat.birthtimeMs].join("/") === identity) fs.renameSync(dest(), src());
    }
    throw error;
  }
  logger.success(t("commands.apply.move_done", { action, dir }));
  return 0;
}
