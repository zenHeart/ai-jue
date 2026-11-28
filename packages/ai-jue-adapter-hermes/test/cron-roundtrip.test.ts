import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyChangesOrThrow,
  CanonicalDocumentSchema,
  toCanonicalDocument,
} from "ai-jue-core";
import hermesExtension from "../src/index";

const hermesAdapter = hermesExtension.adapters[0];
const FIXTURE_WORKSPACE = path.join(__dirname, "..", "fixtures", "project");

describe("hermes target-private cron via tools.hermes.cron", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  function freshRoot(label: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jue-hermes-cron-${label}-`));
    roots.push(dir);
    return dir;
  }

  const SAMPLE_CRON = {
    "demo-job": {
      name: "demo-fixture-job",
      prompt: "cd /tmp && echo demo",
      schedule: "0 12 * * *",
      repeat: 1,
      deliver: "origin",
      enabled: true,
      skills: [],
      created_at: "2026-07-26T00:00:00",
    },
  };

  it("writes cron/jobs.json from tools.hermes.cron with identical output and round-trips back to tools.hermes.cron", async () => {
    const root = freshRoot("roundtrip");
    const projectConfig = {
      context: { global: "Hermes workspace context." },
      skills: {
        "jue-303-fixture/demo": {
          name: "demo-fixture",
          description: "Neutral fixture skill",
          content: "Demo skill body.",
          prompt: "Demo skill body.",
        },
      },
      tools: {
        hermes: {
          cron: SAMPLE_CRON,
        },
      },
    };

    // Core projects config to CanonicalDocument (stripping `tools`) and passes
    // `config.tools.hermes` out-of-band via `WriteContext.toolsConfig`.
    const canonical = toCanonicalDocument(projectConfig);
    expect(canonical).not.toHaveProperty("tools");
    expect(canonical).not.toHaveProperty("cron");

    const changes = await hermesAdapter.write(canonical, {
      artifactRoot: root,
      scope: "project",
      artifactKind: "workspace",
      toolsConfig: projectConfig.tools.hermes,
    });
    const cronChange = changes.find((c) => c.path === "cron/jobs.json");
    expect(cronChange).toBeDefined();
    expect(cronChange).toMatchObject({
      target: "hermes",
      kind: "create",
      ownership: "full",
      scope: "project",
      path: "cron/jobs.json",
    });

    applyChangesOrThrow(root, changes);

    // Output bytes must match the pre-migration full-file JSON format exactly.
    const writtenRaw = fs.readFileSync(path.join(root, "cron", "jobs.json"), "utf8");
    expect(writtenRaw).toBe(JSON.stringify(SAMPLE_CRON, null, 2) + "\n");

    // Second write with the same Canonical + tools.hermes.cron is idempotent.
    const secondChanges = await hermesAdapter.write(canonical, {
      artifactRoot: root,
      scope: "project",
      artifactKind: "workspace",
      toolsConfig: projectConfig.tools.hermes,
    });
    expect(secondChanges).toEqual([]);

    // Reading back populates `tools.hermes.cron` without leaking `cron` or `tools` into Canonical.
    const readTools: Record<string, Record<string, unknown>> = {};
    const roundTripped = await hermesAdapter.read({
      artifactRoot: root,
      scope: "project",
      tools: readTools,
    });
    expect(CanonicalDocumentSchema.parse(roundTripped)).toEqual(canonical);
    expect(roundTripped).not.toHaveProperty("cron");
    expect(roundTripped).not.toHaveProperty("tools");
    expect(readTools.hermes?.cron).toEqual(SAMPLE_CRON);
  });

  it("round-trips the native workspace fixture cron/jobs.json byte-for-byte via tools.hermes.cron", async () => {
    const nativeTools: Record<string, Record<string, unknown>> = {};
    const nativeCanonical = await hermesAdapter.read({
      artifactRoot: FIXTURE_WORKSPACE,
      scope: "project",
      tools: nativeTools,
    });

    const expectedCronRaw = fs.readFileSync(
      path.join(FIXTURE_WORKSPACE, "cron", "jobs.json"),
      "utf8",
    );
    expect(nativeCanonical).not.toHaveProperty("cron");
    expect(nativeTools.hermes?.cron).toEqual(JSON.parse(expectedCronRaw));

    const fresh = freshRoot("native-fixture");
    const changes = await hermesAdapter.write(nativeCanonical, {
      artifactRoot: fresh,
      scope: "project",
      toolsConfig: nativeTools.hermes,
    });
    applyChangesOrThrow(fresh, changes);

    expect(fs.readFileSync(path.join(fresh, "cron", "jobs.json"), "utf8")).toBe(
      expectedCronRaw,
    );

    const reReadTools: Record<string, Record<string, unknown>> = {};
    const reReadCanonical = await hermesAdapter.read({
      artifactRoot: fresh,
      scope: "project",
      tools: reReadTools,
    });
    expect(reReadCanonical).toEqual(nativeCanonical);
    expect(reReadTools.hermes?.cron).toEqual(nativeTools.hermes?.cron);
  });

  it("preserves sibling tools.hermes keys on read and omits tools.hermes when cron/jobs.json is absent", async () => {
    const emptyRoot = freshRoot("empty");
    const toolsOnEmpty: Record<string, Record<string, unknown>> = {};
    await hermesAdapter.read({
      artifactRoot: emptyRoot,
      scope: "project",
      tools: toolsOnEmpty,
    });
    expect(toolsOnEmpty.hermes).toBeUndefined();

    const toolsWithSibling: Record<string, Record<string, unknown>> = {
      hermes: { pluginManifest: { name: "existing-pack" } },
    };
    await hermesAdapter.read({
      artifactRoot: FIXTURE_WORKSPACE,
      scope: "project",
      tools: toolsWithSibling,
    });
    expect(toolsWithSibling.hermes).toEqual({
      pluginManifest: { name: "existing-pack" },
      cron: JSON.parse(
        fs.readFileSync(path.join(FIXTURE_WORKSPACE, "cron", "jobs.json"), "utf8"),
      ),
    });
  });

  it("leaves existing on-disk cron/jobs.json untouched when tools.hermes.cron is not configured", async () => {
    const root = freshRoot("preserve-unmanaged");
    const cronPath = path.join(root, "cron", "jobs.json");
    fs.mkdirSync(path.dirname(cronPath), { recursive: true });
    const existingRaw = JSON.stringify(SAMPLE_CRON, null, 2) + "\n";
    fs.writeFileSync(cronPath, existingRaw, "utf8");

    const changes = await hermesAdapter.write(
      { context: { global: "Updated context." } },
      { artifactRoot: root, scope: "project" },
    );
    expect(changes.some((c) => c.path === "cron/jobs.json")).toBe(false);
    applyChangesOrThrow(root, changes);
    expect(fs.readFileSync(cronPath, "utf8")).toBe(existingRaw);
  });

  it("ignores legacy top-level cron on canonical input and does not write cron in skill-plugin layout", async () => {
    const workspaceRoot = freshRoot("ignore-top-level");
    const legacyCanonical = {
      context: { global: "Only context." },
      cron: SAMPLE_CRON,
    } as unknown as Parameters<typeof hermesAdapter.write>[0];

    const workspaceChanges = await hermesAdapter.write(legacyCanonical, {
      artifactRoot: workspaceRoot,
      scope: "project",
    });
    expect(workspaceChanges.some((c) => c.path === "cron/jobs.json")).toBe(false);

    const pluginRoot = freshRoot("skill-plugin");
    const pluginChanges = await hermesAdapter.write(
      { skills: { demo: { content: "Demo skill.", prompt: "Demo skill." } } },
      {
        artifactRoot: pluginRoot,
        scope: "project",
        artifactKind: "skill-plugin",
        toolsConfig: { cron: SAMPLE_CRON },
      },
    );
    expect(pluginChanges.some((c) => c.path === "cron/jobs.json")).toBe(false);
  });

  it("rejects non-object tools.hermes.cron values explicitly", async () => {
    const root = freshRoot("invalid-cron");
    for (const invalidCron of ["not-an-object", ["job-1"], null, 42]) {
      await expect(
        hermesAdapter.write(
          {},
          {
            artifactRoot: root,
            scope: "project",
            toolsConfig: { cron: invalidCron },
          },
        ),
      ).rejects.toThrow('Hermes "tools.hermes.cron" must be a JSON object');
    }
  });
});
