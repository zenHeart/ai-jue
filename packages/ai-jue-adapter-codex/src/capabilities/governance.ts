import { AI_JUE_END_TAG, AI_JUE_START_TAG, type CanonicalDocument } from "ai-jue-core";

/** Keep scope visible to Codex since AGENTS.md has no native glob selector. */
function projectInstructions(doc: CanonicalDocument): string | undefined {
  const sections = Object.entries(doc.rules ?? {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, rule]) => {
    const patterns = [rule.globs ?? []].flat().join(", ");
    const scope = rule.alwaysApply ? "Always apply" : "Apply only when relevant";
    const section = [
      `## Rule: ${id}`,
      rule.description,
      `${scope}${patterns ? ` (paths: ${patterns})` : ""}.`,
      rule.prompt ?? rule.content,
    ].filter(Boolean).join("\n\n");
    if (/[\r\n]/.test(id) || section.includes(AI_JUE_START_TAG) || section.includes(AI_JUE_END_TAG)) {
      throw new Error("Unsafe Codex rule heading or managed block marker.");
    }
    return section;
  });
  return sections.length
    ? [doc.context?.global?.trimEnd(), ...sections].filter(Boolean).join("\n\n")
    : doc.context?.global;
}

/** Project commands share the native skill writer and require explicit invocation. */
export function projectGovernance(doc: CanonicalDocument): CanonicalDocument {
  const global = projectInstructions(doc);
  const skills = { ...doc.skills };
  const names = new Set(Object.entries(skills).flatMap(([id, skill]) =>
    [id.toLowerCase(), skill.name?.trim().toLowerCase()]));
  for (const [id, command] of Object.entries(doc.commands ?? {})) {
    if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id) || command.userInvocable === false) {
      throw new Error("Codex project commands require a safe ID and explicit user invocation.");
    }
    const name = `jue-command-${id}`;
    if (names.has(name.toLowerCase())) throw new Error(`Codex skill name conflict: ${name}`);
    names.add(name.toLowerCase());
    skills[name] = {
      name,
      description: command.description?.trim() || `Run project command ${id}.`,
      content: [
        command.prompt ?? command.content,
        command.triggers?.length && `Source triggers: ${command.triggers.join(", ")}`,
      ].filter(Boolean).join("\n\n"),
      files: { "agents/openai.yaml": "policy:\n  allow_implicit_invocation: false\n" },
    };
  }
  return {
    ...doc,
    ...(global !== undefined && { context: { ...doc.context, global } }),
    ...(Object.keys(skills).length && { skills }),
  };
}
