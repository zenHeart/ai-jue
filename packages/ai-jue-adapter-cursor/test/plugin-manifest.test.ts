import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { write } from "../src/write";

describe("cursor plugin manifest", () => {
  const originalAiJueLang = process.env.AI_JUE_LANG;
  const originalLang = process.env.LANG;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalAiJueLang === undefined) delete process.env.AI_JUE_LANG;
    else process.env.AI_JUE_LANG = originalAiJueLang;
    if (originalLang === undefined) delete process.env.LANG;
    else process.env.LANG = originalLang;
  });

  it("writes .cursor-plugin/plugin.json with variables passthrough", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-manifest-"));
    try {
      const changes = await write(
        { skills: { demo: { name: "demo", description: "Demo", prompt: "Demo body" } } },
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "plugin",
          pluginManifest: {
            name: "my-plugin",
            version: "1.0.0",
            description: "Test plugin",
            author: { name: "ai-jue" },
            variables: {
              type: "object",
              properties: { API_TOKEN: { type: "string", title: "Token" } },
              required: ["API_TOKEN"],
            },
          },
        },
      );
      applyChangesOrThrow(root, changes);
      const manifest = JSON.parse(
        fs.readFileSync(path.join(root, ".cursor-plugin", "plugin.json"), "utf8"),
      );
      expect(manifest.name).toBe("my-plugin");
      expect(manifest.variables.properties.API_TOKEN).toBeDefined();
      expect(fs.existsSync(path.join(root, "skills", "demo", "SKILL.md"))).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("outputs plugin dropped-fields warning in English when language is en", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-warn-en-"));
    process.env.LANG = "zh_CN.UTF-8";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await write(
        { context: { global: "Project context" } },
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "plugin",
          toolsConfig: { temperature: 0.2 },
          language: "en",
        },
      );

      expect(warnSpy).toHaveBeenCalledTimes(1);
      const message = String(warnSpy.mock.calls[0][0]);
      expect(message).toContain("context.global");
      expect(message).toContain("tools.cursor");
      expect(message).toContain("cursor plugin layout does not write");
      expect(message).not.toMatch(/[\u3400-\u9fff]/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("outputs plugin dropped-fields warning in Chinese when language is zh", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-warn-zh-"));
    process.env.LANG = "en_US.UTF-8";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await write(
        { context: { global: "项目上下文" } },
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "plugin",
          language: "zh",
        },
      );

      expect(warnSpy).toHaveBeenCalledTimes(1);
      const message = String(warnSpy.mock.calls[0][0]);
      expect(message).toContain("context.global");
      expect(message).toContain("cursor plugin 布局不写入");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
