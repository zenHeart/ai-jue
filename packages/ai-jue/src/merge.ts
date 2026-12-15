import { deepMerge } from "ai-jue-core";
import { normalizeBodies } from "./normalize";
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
