import fs from "node:fs";
import path from "node:path";
import { applyExecutionBatch, hashArtifactContent as hash, isWithinRoot, type ArtifactChange } from "ai-jue-core";
import { jsonHash, label, ledger, outputId, type OutputPlan, type RecordEntry } from "./output-ownership";
import { ownership } from "./ownership";
import { userRuntime } from "./paths";
import { safe } from "./personal-sync/skills";
import type { AssetMove } from "./skill-move";
import { logger } from "./logger";
import { t } from "./i18n";

function blocked(dir: string): never {
  throw new Error(t("commands.apply.move_blocked", { dir }));
}

export function inspectOutput(root: string, file: string) {
  const absolute = safe(root, file);
  const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isFile() || stat.nlink !== 1) blocked(file);
  const bytes = fs.readFileSync(absolute);
  const text = bytes.toString("utf8");
  if (!Buffer.from(text).equals(bytes)) blocked(file);
  return { text, mode: stat.mode & 0o777, identity: [stat.dev, stat.ino, stat.birthtimeMs] };
}

/** Refuse lossy JSON conversion (including duplicate keys and rounded numbers).
 * Dots are literal. A service is one value, never a patch to a sibling. */
export function projection(entry: RecordEntry, text?: string) {
  const { keys, file } = entry;
  if (!keys.length) {
    if (!/\.md$/i.test(file)) blocked(file);
    return { value: text, render: (value?: string) => value };
  }
  if (!text || !/\.json$/i.test(file) || keys.length > 2) blocked(file);
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    blocked(file);
  }
  const compact = text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, token => token.startsWith('"') ? token : "");
  const object = (v: unknown) => v && typeof v === "object" && !Array.isArray(v);
  if (!object(doc) || JSON.stringify(doc) !== compact) blocked(file);
  const parent = keys.length === 1 ? doc : Object.prototype.hasOwnProperty.call(doc, keys[0]) && doc[keys[0]];
  if (!object(parent)) blocked(file);
  const key = keys[keys.length - 1];
  return {
    value: Object.prototype.hasOwnProperty.call(parent, key) ? parent[key] : undefined,
    render(value?: unknown) {
      if (value === undefined) delete parent[key];
      else Object.defineProperty(parent, key, { value, enumerable: true });
      return JSON.stringify(doc, null, 2);
    },
  };
}

/** Reconstruct an exact move from signed records. No user-supplied path,
 * JSON key or backup content is accepted as write authority. */
export async function moveOutput(move: AssetMove, plan: OutputPlan, preserved?: ReadonlyMap<string, string>) {
  const { root, owner, scope, writer, adapter, outputs } = plan;
  const runtime = userRuntime(owner.home);
  const store = ownership(root, scope, owner);
  const { prior = [], update } = store.snapshot<RecordEntry[]>(ledger);
  const matches = prior.filter(item => outputId(item) === move.name);
  const [entry] = matches;
  if (matches.length !== 1 || entry.detached || entry.changeOnly || !writer || writer !== entry.writer || entry.source !== hash(owner.source) ||
      plan.selected || !outputs.some(item => !item.changeOnly) || outputs.some(item => outputId(item) === move.name) ||
      entry.consumers.length !== 1 || entry.consumers[0] !== adapter ||
      (scope === "project" && isWithinRoot(root, runtime))) blocked(move.name);
  const dir = label(entry);
  const { file, keys, retired } = entry;
  if ([...preserved?.keys() ?? []].some(p => p.split(path.sep).join("/") === file)) blocked(dir);
  const before = inspectOutput(root, file);
  const { value, render } = projection(entry, before?.text);
  const digest = (v: unknown) => keys.length ? jsonHash(v) : hash(String(v));
  if (retired ? value !== undefined : value === undefined || digest(value) !== entry.hash) blocked(dir);

  const action = move.restore ? "--restore-output" : "--retire-output";
  const token = hash(JSON.stringify([action, root, runtime, store.runtime, scope, prior, move.name,
    before, outputs, [...preserved ?? []]]));
  const backup = "backups/retired/" + (retired ? entry.lastMove : token) + ".json";
  const saved = inspectOutput(runtime, backup);
  if (retired && (!saved || hash(saved.text) !== retired)) blocked(dir);
  if (Boolean(retired) !== move.restore) {
    if (!entry.lastMove || entry.lastMove !== move.confirm) blocked(dir);
    logger.success(t("commands.apply.move_done", { action, dir }));
    return 0;
  }

  const data = retired ? JSON.parse(saved!.text) : { value, mode: before!.mode };
  const bytes = JSON.stringify(data);
  // If recording failed, an exact private backup may already exist. Never overwrite it.
  if (digest(data.value) !== entry.hash || (!retired && saved && saved.text !== bytes)) blocked(dir);
  const content = render(move.restore ? data.value : undefined);
  logger.info(t("commands.apply.move_preview", {
    action, adapter, scope, dir, backup, source: owner.provider ?? "config#" + entry.source.slice(0, 12),
  }));
  if (move.preview && !move.check) {
    logger.log("--confirm-plan " + token);
    return 0;
  }
  if (move.confirm !== token) throw new Error(t("commands.apply.move_confirm"));
  if (move.check) return 3;

  const change: ArtifactChange = {
    path: file, scope, target: adapter, risk: "high", requiresApproval: true, atomicState: "planned",
    kind: keys.length ? "update" : retired ? "create" : "delete",
    ownership: keys.length ? "merged-keys" : "full", ownedKeys: keys.length ? [keys[0]] : undefined,
    beforeHash: before ? hash(before.text) : null, afterHash: content === undefined ? null : hash(content), content,
  };
  // Backup only the authorized value. Keep it outside the project even on rollback.
  const expected = retired ?? hash(bytes);
  const receipt = update(prior.map(item => item === entry
    ? { ...item, lastMove: token, retired: retired ? undefined : expected } : item));
  if (!retired && !saved) {
    fs.mkdirSync(path.dirname(safe(runtime, backup)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(safe(runtime, backup), bytes, { mode: 0o600, flag: "wx" });
  }
  if (hash(inspectOutput(runtime, backup)?.text ?? "") !== expected ||
      JSON.stringify(inspectOutput(root, file)) !== JSON.stringify(before)) blocked(dir);
  const batch = await applyExecutionBatch([
    { root, changes: [change], options: { expectedScope: scope, authorizedTargets: new Set([file]) } },
    { root: store.runtime, changes: [receipt], options: { expectedScope: scope } },
  ], async () => {
    if (inspectOutput(root, file)?.text !== content || hash(inspectOutput(runtime, backup)?.text ?? "") !== expected ||
        hash(inspectOutput(store.runtime, receipt.path)?.text ?? "") !== receipt.afterHash) blocked(dir);
    if (retired && !keys.length) fs.chmodSync(safe(root, file), data.mode);
  });
  if (batch.some(result => result.status !== "applied")) blocked(dir);
  logger.success(t("commands.apply.move_done", { action, dir }));
  return 0;
}
