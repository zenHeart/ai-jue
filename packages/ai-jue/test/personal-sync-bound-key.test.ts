import { describe, expect, it } from "vitest";
import { parseBoundSkillKey, selectedBoundSkillKey } from "../src/personal-sync/skills";

describe("personal sync bound skill key", () => {
  const targets = ["claude", "codex", "grok", "@fixture/adapter#neutral"] as const;
  it.each(targets)("preserves the exact bound selector %s", (target) => {
    expect(parseBoundSkillKey(`${target}/review.v1`, targets)).toEqual({ target, name: "review.v1" });
  });
  it.each(["review", "/review", "grok/", "grok/../review", "grok/constructor", "grok/prototype", "@fixture/other#neutral/review", "@fixture/adapter#other/review", "@fixture/adapter#neutral/review/extra"])("rejects %s", (key) => {
    expect(() => parseBoundSkillKey(key, targets)).toThrow();
  });
  it("does not replace unbound Grok with Codex", () => {
    expect(() => parseBoundSkillKey("grok/review", ["codex"])).toThrow();
  });
});

describe("personal sync explicit operation key", () => {
  const targets = ["codex", "grok", "@fixture/adapter#neutral"] as const;
  it.each(targets)("preserves bound operation target %s", target => {
    expect(selectedBoundSkillKey(target + "/review.v1", targets, ["review.v1"])).toEqual({ target, name: "review.v1" });
  });
  it("does not grant Grok authority through an existing Codex binding", () => {
    expect(() => selectedBoundSkillKey("grok/review.v1", ["codex"], ["review.v1"])).toThrow();
  });
  it("rejects an unselected skill and an unbound scoped adapter", () => {
    expect(() => selectedBoundSkillKey("codex/other", targets, ["review.v1"])).toThrow();
    expect(() => selectedBoundSkillKey("@fixture/adapter#other/review.v1", targets, [])).toThrow();
  });
  it("retains empty selection semantics without allowing invalid names", () => {
    expect(selectedBoundSkillKey("codex/review.v2", targets, [])).toEqual({ target: "codex", name: "review.v2" });
    expect(() => selectedBoundSkillKey("codex/../review", targets, [])).toThrow();
  });
});
