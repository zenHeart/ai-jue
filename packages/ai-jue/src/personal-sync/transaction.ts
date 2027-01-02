import fs from "node:fs";
import os from "node:os";
import { isDeepStrictEqual } from "node:util";
import { readDeviceState, writeDeviceState } from "../ownership";
import { hashArtifactContent, type ArtifactChange } from "ai-jue-core";
import { installFiles, safe } from "./skills";

interface Receipt<T> {
  before: T;
  after: T;
  forward: ArtifactChange[];
  reverse: ArtifactChange[];
}
function reverseChanges(changes: ArtifactChange[]): ArtifactChange[] {
  return changes.map((c) => {
    const file = safe(os.homedir(), c.path);
    const content = c.beforeHash === null ? undefined : fs.readFileSync(file);
    if (content && hashArtifactContent(content) !== c.beforeHash)
      throw new Error("Changed during preview: " + c.path);
    return {
      ...c,
      beforeHash: c.afterHash,
      afterHash: c.beforeHash,
      kind:
        c.kind === "delete"
          ? "create"
          : c.kind === "create"
            ? "delete"
            : "update",
      content: content && {
        content: content.toString("base64"),
        encoding: "base64",
      },
    };
  });
}
function pendingChanges(changes: ArtifactChange[]): ArtifactChange[] {
  return changes.filter((c) => {
    const file = safe(os.homedir(), c.path);
    const actual = fs.existsSync(file)
      ? hashArtifactContent(fs.readFileSync(file))
      : null;
    if (actual === c.afterHash) return false;
    if (actual !== c.beforeHash)
      throw new Error("Local edit requires review: " + c.path);
    return true;
  });
}
/** Do not let multiple Adapter plans for one path create an ambiguous journal.
 * Compare the complete change, including preimage and authorization metadata;
 * identical output bytes alone do not establish equivalent plans. */
export function normalizePersonalSyncChanges(home: string, changes: readonly ArtifactChange[]): ArtifactChange[] {
  const byPath = new Map<string, ArtifactChange>();
  for (const change of changes) {
    const file = safe(home, change.path);
    const previous = byPath.get(file);
    if (previous) {
      if (!isDeepStrictEqual(previous, change))
        throw new Error("Conflicting personal sync plans: " + change.path);
      continue;
    }
    byPath.set(file, change);
  }
  return [...byPath.values()];
}

/** Persist both preimages and the next baseline before writing. Retrying a killed receive can finish a mixed before/after state. */
export function transact<T>(
  dir: string,
  before: T,
  after: T,
  changes: ArtifactChange[],
  save: (s: T) => void,
): void {
  changes = normalizePersonalSyncChanges(os.homedir(), changes);
  if (!changes.length) {
    save(after);
    return;
  }
  const receipt: Receipt<T> = {
    before,
    after,
    forward: changes,
    reverse: reverseChanges(changes),
  };
  writeDeviceState(safe(dir, "pending.json"), receipt);
  recover(dir, save);
}
export function recover<T>(dir: string, save: (state: T) => void): void {
  const file = safe(dir, "pending.json");
  if (!fs.existsSync(file)) return;
  const receipt: Receipt<T> = readDeviceState<Receipt<T>>(file);
  installFiles(os.homedir(), pendingChanges(receipt.forward));
  if (pendingChanges(receipt.forward).length)
    throw new Error("Skill readback failed.");
  save(receipt.after);
  writeDeviceState(safe(dir, "backup.json"), receipt);
  fs.unlinkSync(file);
}
/** Undo restores the asset baseline. Scheduling belongs to the current device. */
export function undo<T extends { job?: string }>(
  dir: string,
  current: T,
  save: (state: T) => void,
): void {
  const file = safe(dir, "backup.json");
  if (!fs.existsSync(file)) throw new Error("No local receive backup.");
  const previous: Receipt<T> = readDeviceState<Receipt<T>>(file);
  transact(
    dir,
    current,
    { ...previous.before, job: current.job },
    pendingChanges(previous.reverse),
    save,
  );
}
