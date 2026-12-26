import { applyExecutionBatch, hashArtifactContent as hash, type ArtifactChange } from "ai-jue-core";
import { ownership, type Receipt, type Registration } from "./ownership";
import { jsonHash, label, ledger, outputId, type OutputPlan, type RecordEntry } from "./output-ownership";
import { inspectOutput, projection } from "./output-move";
import { verifySkill, type AssetMove } from "./skill-move";
import { logger } from "./logger";
import { t } from "./i18n";

function blocked(): never {
  throw new Error(t("commands.apply.detach_blocked"));
}

interface SharedAsset {
  id: string;
  dir: string;
  registration: Registration & { consumers?: string[] };
  inspect(): unknown;
  update(consumers: string[], detached: Registration["detached"]): ArtifactChange;
}

/** Only current projections can prove the remaining Adapter still uses this copy.
 * Keep the signed history after re-enrollment so a previous approval cannot replay. */
export async function sharedAssets(plan: OutputPlan, move?: AssetMove) {
  const { root, scope, owner, adapter, writer } = plan;
  if (plan.selected || !writer) return move ? blocked() : 0;
  const store = ownership(root, scope, owner);
  const assets: SharedAsset[] = [];
  for (const dir of new Set(plan.skills)) {
    const id = outputId({ file: dir, keys: [], hash: null });
    if (move && id !== move.name) continue;
    const { prior, update } = store.snapshot<Receipt>(dir);
    if (!prior?.skill || prior.retired || prior.writer || prior.source !== owner.source) continue;
    assets.push({ id, dir, registration: prior,
      inspect: () => verifySkill(root, dir, prior.files),
      update: (consumers, detached) => update({ ...prior, consumers, detached }),
    });
  }
  const { prior = [], update } = store.snapshot<RecordEntry[]>(ledger);
  const active = new Map(plan.outputs.map(item => [outputId(item), item]));
  for (const entry of prior) {
    const id = outputId(entry);
    if (entry.changeOnly || entry.retired || entry.source !== hash(owner.source) ||
        !entry.hash || active.get(id)?.hash !== entry.hash) continue;
    assets.push({ id, dir: label(entry), registration: entry,
      inspect() {
        const file = inspectOutput(root, entry.file);
        const { value } = projection(entry, file?.text);
        if (!file || (entry.keys.length ? jsonHash(value) : hash(file.text)) !== entry.hash) blocked();
        return file;
      },
      update: (consumers, detached) => update(prior.map(item => item === entry
        ? { ...item, consumers, detached, writer } : item)),
    });
  }

  if (!move) {
    for (const { id, dir, registration } of assets) {
      const { consumers, writers } = registration;
      if (!consumers?.includes(adapter) || consumers.length < 2) continue;
      if (writers?.[adapter] !== writer) {
        logger.warn(t("commands.apply.detach_blocked"));
        continue;
      }
      for (const user of consumers) if (user !== adapter)
        logger.info(dir + " (" + consumers.join(", ") + ") --detach-consumer " + user + " --shared-asset " + id);
    }
    return 0;
  }

  const matches = assets.filter(asset => asset.id === move.name);
  const consumer = move.detach;
  if (matches.length !== 1 || !consumer || consumer === adapter) blocked();
  const { registration, inspect, dir, update: change } = matches[0];
  const { consumers, writers, detached } = registration;
  if (!consumers?.includes(adapter) || writers?.[adapter] !== writer) blocked();
  const before = JSON.stringify(inspect());
  const action = "--detach-consumer " + consumer;
  if (!consumers.includes(consumer)) {
    if (detached?.consumer !== consumer || detached.token !== move.confirm) blocked();
  } else {
    const remaining = consumers.filter(id => id !== consumer);
    const token = hash(JSON.stringify([root, scope, store.runtime, adapter, writer, consumer, move.name, registration, before]));
    logger.info(t("commands.apply.detach_preview", { dir, scope, user: consumer, users: remaining.join(", ") }));
    if (move.preview && !move.check) {
      logger.log("--confirm-plan " + token);
      return 0;
    }
    if (move.confirm !== token) throw new Error(t("commands.apply.move_confirm"));
    if (move.check) return 3;
    const receipt = change(remaining, { consumer, token });
    const [result] = await applyExecutionBatch([
      { root: store.runtime, changes: [receipt], options: { expectedScope: scope } },
    ], async () => {
      if (JSON.stringify(inspect()) !== before ||
          hash(inspectOutput(store.runtime, receipt.path)?.text ?? "") !== receipt.afterHash) blocked();
    });
    if (result.status !== "applied") blocked();
  }
  logger.success(t("commands.apply.move_done", { action, dir }));
  return 0;
}
