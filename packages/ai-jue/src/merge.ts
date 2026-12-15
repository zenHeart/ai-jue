import { deepMerge } from "ai-jue-core";
import { MergedConfig } from "./config";

function getGlobalContext(config: MergedConfig): string {
  return typeof config?.context?.global === "string"
    ? config.context.global.trim()
    : "";
}

/**
 * `AGENTS.md` is additive across layers while structured assets keep deep-merge
 * semantics. Keeping this in one place prevents resolver/preset drift.
 */
export function mergeConfigWithLayeredContext(
  base: MergedConfig,
  incoming: MergedConfig,
): MergedConfig {
  const baseContext = getGlobalContext(base);
  const incomingContext = getGlobalContext(incoming);
  // A later prompt must replace an earlier file body, even across aliases.
  const skills = incoming.skills && Object.fromEntries(Object.entries(incoming.skills).map(([id, skill]) => {
    if (skill.prompt !== undefined && skill.content !== undefined && skill.prompt !== skill.content)
      throw new Error("Conflicting prompt and content in skills." + id);
    const body = skill.content ?? skill.prompt;
    return [id, body === undefined ? skill : { ...skill, content: body, prompt: body }];
  }));
  const merged = deepMerge(base, skills ? { ...incoming, skills } : incoming);
  const layeredContext = [baseContext, incomingContext]
    .filter(Boolean)
    .join("\n\n");

  if (layeredContext) {
    merged.context = merged.context || {};
    merged.context.global = layeredContext;
  }

  return merged;
}
