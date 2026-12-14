import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { randomUUID } from "node:crypto";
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
/** Persist both preimages and the next baseline before writing. Retrying a killed receive can finish a mixed before/after state. */
export function transact<T>(
  dir: string,
  before: T,
  after: T,
  changes: ArtifactChange[],
  save: (s: T) => void,
): void {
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
  const tmp = path.join(dir, randomUUID() + ".tmp");
  fs.writeFileSync(tmp, JSON.stringify(receipt), { mode: 0o600 });
  fs.renameSync(tmp, path.join(dir, "pending.json"));
  recover(dir, save);
}
export function recover<T>(dir: string, save: (state: T) => void): void {
  const file = path.join(dir, "pending.json");
  if (!fs.existsSync(file)) return;
  const receipt: Receipt<T> = JSON.parse(fs.readFileSync(file, "utf8"));
  installFiles(os.homedir(), pendingChanges(receipt.forward));
  if (pendingChanges(receipt.forward).length)
    throw new Error("Skill readback failed.");
  save(receipt.after);
  fs.renameSync(file, path.join(dir, "backup.json"));
}
/** Undo restores the asset baseline. Scheduling belongs to the current device. */
export function undo<T extends { automatic: boolean }>(
  dir: string,
  current: T,
  save: (state: T) => void,
): void {
  const file = path.join(dir, "backup.json");
  if (!fs.existsSync(file)) throw new Error("No local receive backup.");
  const previous: Receipt<T> = JSON.parse(fs.readFileSync(file, "utf8"));
  transact(
    dir,
    current,
    { ...previous.before, automatic: current.automatic },
    pendingChanges(previous.reverse),
    save,
  );
}
