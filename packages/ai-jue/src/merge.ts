import { deepMerge } from "ai-jue-core";
import { normalizeBodies } from "./normalize";
import { logger } from "./logger";
import type { MergedConfig } from "./config";

function getGlobalContext(config: MergedConfig): string {
  return typeof config?.context?.global === "string"
    ? config.context.global.trim()
    : "";
}

export function layeredInstructions(...layers: MergedConfig[]): string {
  return layers.map(getGlobalContext).filter(Boolean).join("\n\n");
}

/**
 * `AGENTS.md` is additive across layers while structured assets keep deep-merge
 * semantics. Keeping this in one place prevents resolver/preset drift.
 */
export function mergeConfigWithLayeredContext(
  base: MergedConfig,
  incoming: MergedConfig,
): MergedConfig {
  const layeredContext = layeredInstructions(base, incoming);
  const merged = deepMerge(base, normalizeBodies(incoming));
  if (layeredContext) merged.context = { ...merged.context, global: layeredContext };
  return merged;
}

/** Explicit sibling Presets and direct references contribute whole Skill bundles, not partial patches.
 * Keep the ordinary layered merge for inline edits and other asset types.
 * Source names are declaration chains, never native paths or file contents.
 */
export function mergeOrderedSkillLayer(
  base: MergedConfig,
  incoming: MergedConfig,
  source: string,
  owners: Map<string, string>,
  origins?: ReadonlyMap<string, string>,
): MergedConfig {
  const merged = mergeConfigWithLayeredContext(base, incoming);
  const skills = normalizeBodies(incoming).skills;
  if (!skills) return merged;
  for (const name of Object.keys(skills)) {
    const previous = owners.get(name);
    const incomingOrigin = origins?.get(name) ?? source;
    if (previous !== undefined) {
      logger.warn(`Skill conflict: ${JSON.stringify(name)} from ${JSON.stringify(incomingOrigin)} overrides ${JSON.stringify(previous)}`);
    }
    owners.set(name, incomingOrigin);
  }
  merged.skills = { ...merged.skills, ...skills };
  return merged;
}
