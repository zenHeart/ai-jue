import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

describe("cursor marketplace manifest", () => {
  it("ships a neutral multi-plugin fixture matching the documented shape", () => {
    const fixture = JSON.parse(
      fs.readFileSync(
        path.join(
          __dirname,
          "..",
          "fixtures",
          "marketplace",
          ".cursor-plugin",
          "marketplace.json",
        ),
        "utf8",
      ),
    );
    expect(fixture.plugins).toHaveLength(2);
    for (const plugin of fixture.plugins) {
      expect(
        fs.existsSync(path.join(__dirname, "..", "fixtures", "marketplace", plugin.source)),
      ).toBe(true);
    }
  });

  it("keeps marketplace index metadata outside the Canonical read result", async () => {
    const root = path.join(__dirname, "..", "fixtures", "marketplace", "first-plugin");
    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(canonical).not.toHaveProperty("tools");
    expect(canonical).not.toHaveProperty("marketplace");
  });

  it("writes the official multi-plugin repository shape", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-marketplace-"));
    const changes = await write(
      { skills: { demo: { name: "demo", description: "Demo", prompt: "Demo body" } } },
      {
        scope: "project",
        artifactRoot: root,
        artifactKind: "plugin",
        toolsConfig: {
          marketplace: {
            name: "jue-marketplace",
            owner: { name: "ai-jue", email: "plugins@example.com" },
            metadata: { description: "AI-Jue plugins" },
            plugins: [{ name: "jue-plugin", source: "jue-plugin" }],
          },
        },
        pluginManifest: {
          name: "jue-plugin",
          version: "1.0.0",
          author: { name: "ai-jue" },
        },
      },
    );
    applyChangesOrThrow(root, changes);
    const marketplace = JSON.parse(
      fs.readFileSync(path.join(root, ".cursor-plugin", "marketplace.json"), "utf8"),
    );
    expect(marketplace.name).toBe("jue-marketplace");
    expect(marketplace.owner.email).toBe("plugins@example.com");
    expect(marketplace.plugins[0]).toEqual({ name: "jue-plugin", source: "jue-plugin" });
  });

  it("rejects absolute or escaping plugin sources", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-marketplace-invalid-"));
    await expect(
      write(
        {},
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "plugin",
          toolsConfig: {
            marketplace: {
              name: "jue-marketplace",
              owner: { name: "ai-jue" },
              plugins: [{ name: "bad", source: "../outside" }],
            },
          },
        },
      ),
    ).rejects.toThrow("must be a relative path");
  });

  it("accepts the documented object source form and validates unique names", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-marketplace-source-"));
    const changes = await write(
      {},
      {
        scope: "project",
        artifactRoot: root,
        artifactKind: "project",
        toolsConfig: {
          marketplace: {
            name: "jue-marketplace",
            owner: { name: "ai-jue" },
            plugins: [
              {
                name: "jue-plugin",
                source: { path: "jue-plugin", ref: "v1.0.0" },
              },
            ],
          },
        },
      },
    );
    applyChangesOrThrow(root, changes);
    const marketplace = JSON.parse(
      fs.readFileSync(path.join(root, ".cursor-plugin", "marketplace.json"), "utf8"),
    );
    expect(marketplace.plugins[0].source).toEqual({ path: "jue-plugin", ref: "v1.0.0" });

    await expect(
      write(
        {},
        {
          scope: "project",
          artifactRoot: root,
          artifactKind: "project",
          toolsConfig: {
            marketplace: {
              name: "jue-marketplace",
              owner: { name: "ai-jue" },
              plugins: [
                { name: "jue-plugin", source: "first" },
                { name: "jue-plugin", source: "second" },
              ],
            },
          },
        },
      ),
    ).rejects.toThrow("plugin names must be unique");
  });

  it("keeps single-plugin output unchanged when marketplace config is absent", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-single-plugin-"));
    const changes = await write(
      { skills: { demo: { name: "demo", description: "Demo", prompt: "Demo body" } } },
      {
        scope: "project",
        artifactRoot: root,
        artifactKind: "plugin",
        pluginManifest: { name: "jue-plugin", version: "1.0.0", author: { name: "ai-jue" } },
      },
    );
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".cursor-plugin", "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".cursor-plugin", "marketplace.json"))).toBe(false);
  });

  it("writes the index beside project output without leaking it into settings", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-project-marketplace-"));
    const changes = await write(
      {},
      {
        scope: "project",
        artifactRoot: root,
        artifactKind: "project",
        toolsConfig: {
          marketplace: {
            name: "jue-marketplace",
            owner: { name: "ai-jue" },
            plugins: [{ name: "jue-plugin", source: "jue-plugin" }],
          },
        },
      },
    );
    applyChangesOrThrow(root, changes);
    expect(fs.existsSync(path.join(root, ".cursor-plugin", "marketplace.json"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".cursor", "settings.json"))).toBe(false);
  });
});
