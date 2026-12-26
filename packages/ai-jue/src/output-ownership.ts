import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { checkExecution, computeMergedJsonKey, hashArtifactContent, resolvePathWithinRoot,
  type ApplyScope, type ArtifactChange } from "ai-jue-core";
import { isProjectMarkdown } from "./paths";
import { ownership, type OwnershipOptions } from "./ownership";
import { logger } from "./logger";
import { t } from "./i18n";

interface Output {
  file: string;
  keys: string[];
  hash: string | null;
}
interface RecordEntry extends Output {
  source: string;
  consumers: string[];
}
export interface OutputPlan {
  root: string;
  scope: ApplyScope;
  owner: OwnershipOptions;
  selected: boolean;
  adapter: string;
  outputs: Output[];
  skills: string[];
}

const digest = (text?: string) => text === undefined ? null : hashArtifactContent(text);
const label = ({ file, keys }: Output) => [file, ...keys].join(" / ");
const id = ({ file, keys }: Output) => JSON.stringify([file, ...keys]);

export function observe(plan: OutputPlan, absolute: string, keys: string[], value?: string) {
  const file = path.relative(plan.root, absolute).split(path.sep).join("/");
  resolvePathWithinRoot(plan.root, file, { rejectSymlinks: true });
  // Project authoring files already have per-file receipts in selected-skills.
  if (!keys.length && plan.scope === "project" && isProjectMarkdown(file)) return;
  plan.outputs.push({ file, keys, hash: keys.length && value !== undefined ? jsonHash(JSON.parse(value)) : digest(value) });
}

/** Whitespace and property order belong to the editor. Array order belongs to the value. */
function jsonHash(value: unknown) {
  return digest(JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
}

/** Include additional keys composed by the Adapter after its mapping returned.
 * Recheck the final contribution before it can be combined with another target. */
export function completeOutputs(plan: OutputPlan, changes: ArtifactChange[]) {
  for (const change of changes) {
    if (change.kind === "delete" && /\.md$/i.test(change.path)) throw new Error("Review removal of " + change.path);
    if (change.ownership !== "merged-keys" || !/\.json$/i.test(change.path)) continue;
    if (typeof change.content !== "string" || change.kind === "delete") throw new Error("Review JSON change at " + change.path);
    const desired = JSON.parse(change.content);
    const absolute = resolvePathWithinRoot(plan.root, change.path, { rejectSymlinks: true });
    const claims = plan.outputs.filter(item => item.file === change.path);
    for (const key of change.ownedKeys ?? []) {
      if (!claims.some(item => item.keys[0] === key)) observe(plan, absolute, [key], JSON.stringify(field(desired, [key])));
    }
    for (const item of claims) {
      if (jsonHash(field(desired, item.keys)) !== item.hash) conflict(item, [plan.adapter]);
    }
  }
}

function field(value: unknown, keys: string[]): unknown {
  for (const key of keys) {
    if (!value || typeof value !== "object" || !Object.prototype.hasOwnProperty.call(value, key)) return;
    value = Reflect.get(value, key);
  }
  return value;
}

function read(root: string, output: Output) {
  const file = resolvePathWithinRoot(root, output.file, { rejectSymlinks: true });
  if (!fs.existsSync(file)) return null;
  const bytes = fs.readFileSync(file);
  return output.keys.length ? jsonHash(field(JSON.parse(bytes.toString()), output.keys)) : hashArtifactContent(bytes);
}

function conflict(output: Output, users: string[]): never {
  throw new Error(t("commands.apply.output_conflict", { dir: label(output), users: users.join(", ") }));
}

/** A named entry is indivisible. Never splice two service definitions or split dotted IDs. */
export function combineJson(root: string, group: ArtifactChange[], claims: Output[]): ArtifactChange {
  const first = group[0];
  const fail = (): never => { throw new Error("Conflicting JSON outputs: " + first.path); };
  const file = resolvePathWithinRoot(root, first.path, { rejectSymlinks: true });
  const initial = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  let merged = initial;
  const keys = new Set<string>();
  for (const change of group) {
    if (change.ownership !== "merged-keys" || !change.ownedKeys?.length || change.scope !== first.scope ||
        change.beforeHash !== first.beforeHash || change.kind !== first.kind || typeof change.content !== "string" ||
        first.scope === "local" || change.requiresApproval || checkExecution(root, [change], { expectedScope: first.scope }).status !== "pending") return fail();
    const desired = JSON.parse(change.content);
    for (const key of change.ownedKeys) {
      keys.add(key);
      const entries = claims.filter(item => item.keys[0] === key && item.keys.length === 2);
      if (!entries.length) {
        merged = computeMergedJsonKey(merged, key, field(desired, [key]));
        continue;
      }
      const delta = entries.filter(item => !isDeepStrictEqual(field(desired, item.keys), field(initial, item.keys)));
      const values = Object.fromEntries(delta.map(item => [item.keys[1], field(desired, item.keys)]));
      if (!isDeepStrictEqual(computeMergedJsonKey(initial, key, values, "entries")[key], desired[key])) return fail();
      merged = computeMergedJsonKey(merged, key, values, "entries");
    }
  }
  if (claims.some(item => jsonHash(field(merged, item.keys)) !== item.hash)) return fail();
  const content = JSON.stringify(merged, null, 2);
  const risk = group.some(item => item.risk === "high") ? "high" : group.some(item => item.risk === "medium") ? "medium" : "low";
  return { ...first, risk, ownedKeys: [...keys], content, afterHash: hashArtifactContent(content) };
}

/** Bind participation to the individual projection, never to an entire invocation.
 * A matching unmanaged value stays unmanaged even on a successful apply. */
export function planOutputs(plans: OutputPlan[], preview: boolean) {
  const groups = new Map<string, OutputPlan[]>();
  for (const plan of plans) {
    const key = JSON.stringify([plan.root, plan.scope]);
    groups.set(key, [...groups.get(key) ?? [], plan]);
  }
  return [...groups.values()].map(group => planScope(group, preview));
}

function planScope(plans: OutputPlan[], preview: boolean) {
  const [base] = plans;
  const { root, scope, owner } = base;
  const source = hashArtifactContent(owner.source);
  const store = ownership(root, scope, owner);
  const { prior = [], update } = store.snapshot<RecordEntry[]>("\0mapped-outputs");
  const records = new Map(prior.map(entry => [id(entry), entry]));
  const claims = new Map<string, RecordEntry>();
  const skills = new Map<string, string[]>();
  for (const plan of plans) {
    if (owner.source !== plan.owner.source || owner.runtimeDir !== plan.owner.runtimeDir)
      throw new Error("Expected one source, scope and workspace per batch.");
    plan.owner.consumers = skills;
    for (const dir of plan.skills) skills.set(dir, [...skills.get(dir) ?? [], plan.adapter]);
    for (const item of plan.outputs) {
      const old = claims.get(id(item));
      if (old && old.hash !== item.hash) conflict(item, [...old.consumers, plan.adapter]);
      claims.set(id(item), { ...item, source, consumers: [...old?.consumers ?? [], plan.adapter] });
    }
  }
  // Reject a whole-map claim that overlaps a named entry, including past grants.
  const shapes = new Map<string, RecordEntry>();
  for (const item of [...prior, ...claims.values()]) {
    const parent = JSON.stringify([item.file, item.keys[0]]);
    const previous = shapes.get(parent);
    if (previous && previous.keys.length !== item.keys.length) conflict(item, previous.consumers);
    shapes.set(parent, item);
  }
  for (const [key, item] of claims) {
    const old = records.get(key);
    const current = read(root, item);
    // A native self-conversion checks its own input. Leave any earlier grant
    // untouched, including its old digest, so this cannot authorize later edits.
    const self = item.consumers.length === 1 && owner.provider?.endsWith("#" + item.consumers[0]);
    if (current === item.hash && (!old || self)) continue;
    if (old ? old.source !== source || current !== old.hash ||
        (current !== item.hash && old.consumers.some(user => !item.consumers.includes(user))) : current !== null)
      conflict(item, old?.consumers ?? item.consumers);
    if (item.hash === null) conflict(item, item.consumers);
    records.set(key, { ...item, consumers: [...new Set([...old?.consumers ?? [], ...item.consumers])].sort() });
  }
  for (const entry of prior) {
    if (!claims.has(id(entry)) && entry.source === source &&
        plans.some(plan => !plan.selected && entry.consumers.includes(plan.adapter)))
      logger.warn(t("commands.apply.output_retained", { dir: label(entry), users: entry.consumers.join(", ") }));
  }
  const next = [...records.values()];
  return {
    root: store.runtime, options: { expectedScope: scope },
    changes: preview || isDeepStrictEqual(prior, next) ? [] : [update(next)],
    verify() {
      for (const item of claims.values()) if (read(root, item) !== item.hash) conflict(item, item.consumers);
    },
  };
}
