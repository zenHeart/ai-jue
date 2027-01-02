import { describe, expect, it } from "vitest";
import { personalRepositoryConfig } from "../src/personal-sync/repository-config";

describe("personal repository config from canonical Adapter selections", () => {
  const grok = { selection: "ai-jue-adapter-grok", packageName: "ai-jue-adapter-grok", version: "3.2.8" };
  const neutral = { selection: "@fixture/adapter#neutral", packageName: "@fixture/adapter", version: "1.2.3" };
  const other = { ...neutral, selection: "@fixture/adapter#other" };
  it("retains the official package identity without adding a prefix", () => {
    expect(personalRepositoryConfig([grok]).dependencies).toEqual({ "ai-jue-adapter-grok": "3.2.8" });
  });
  it("deduplicates dependencies but preserves both exact Adapter selectors", () => {
    expect(personalRepositoryConfig([neutral, other, neutral])).toEqual({
      dependencies: { "@fixture/adapter": "1.2.3" },
      config: { extensions: ["@fixture/adapter"], targets: {
        "@fixture/adapter#neutral": { artifact: "project", scope: "user" },
        "@fixture/adapter#other": { artifact: "project", scope: "user" },
      } },
    });
  });
  it("retains independent official and third-party target identities", () => {
    expect(Object.keys(personalRepositoryConfig([grok, neutral]).config.targets)).toEqual([grok.selection, neutral.selection]);
  });
  it("rejects conflicting evidence for one package version", () => {
    expect(() => personalRepositoryConfig([neutral, { ...other, version: "2.0.0" }])).toThrow();
  });
  it.each(["@other/adapter#neutral", "@fixture/adapter#", "@fixture/adapter#neutral#other", "neutral"])("rejects inconsistent selector %s", selection => {
    expect(() => personalRepositoryConfig([{ ...neutral, selection }])).toThrow();
  });
  it("rejects empty selection", () => { expect(() => personalRepositoryConfig([])).toThrow(); });
});
