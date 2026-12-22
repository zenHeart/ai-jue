import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it, onTestFinished } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

const cronJobs = {
  "demo-job": {
    name: "demo-fixture-job",
    prompt: "echo demo",
    schedule: "0 12 * * *",
    repeat: 1,
    deliver: "origin",
    enabled: true,
    customHermesField: "preserved",
  },
};

describe("Hermes target-private cron", () => {
  it("writes tools.hermes.cron to cron/jobs.json and is idempotent", async () => {
    const root = tempRoot("jue-hermes-cron-private-");
    const context = {
      artifactRoot: root,
      scope: "project" as const,
      artifactKind: "workspace",
      toolsConfig: { cron: cronJobs },
    };

    const first = await write({}, context);
    expect(first.map((change) => change.path)).toContain("cron/jobs.json");
    applyChangesOrThrow(root, first);
    expect(JSON.parse(fs.readFileSync(path.join(root, "cron", "jobs.json"), "utf8"))).toEqual(
      cronJobs,
    );
    expect(await write({}, context)).toEqual([]);
  });

  it("keeps cron outside the Canonical read result", async () => {
    const root = tempRoot("jue-hermes-cron-read-");
    fs.mkdirSync(path.join(root, "cron"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "cron", "jobs.json"),
      `${JSON.stringify(cronJobs, null, 2)}\n`,
    );

    const canonical = await read({ artifactRoot: root, scope: "project" });
    expect(canonical).not.toHaveProperty("cron");
  });

  it("rejects malformed target-private cron configuration", async () => {
    const root = tempRoot("jue-hermes-cron-invalid-");
    await expect(
      write({}, {
        artifactRoot: root,
        scope: "project",
        artifactKind: "workspace",
        toolsConfig: { cron: [] },
      }),
    ).rejects.toThrow("tools.hermes.cron must be an object");

    await expect(
      write({}, {
        artifactRoot: root,
        scope: "project",
        artifactKind: "workspace",
        toolsConfig: { cron: { "bad-job": "not-an-object" } },
      }),
    ).rejects.toThrow('tools.hermes.cron job "bad-job" must be an object');

    await expect(
      write({}, {
        artifactRoot: root,
        scope: "project",
        artifactKind: "workspace",
        toolsConfig: { cron: { "../unsafe": { schedule: "0 12 * * *" } } },
      }),
    ).rejects.toThrow("must be a non-empty path-safe string");

    await expect(
      write({}, {
        artifactRoot: root,
        scope: "project",
        artifactKind: "workspace",
        toolsConfig: {
          cron: {
            "credential-job": {
              headers: { Authorization: "Bearer literal-value" },
            },
          },
        },
      }),
    ).rejects.toThrow("must reference a runtime environment variable");
  });

  it("rejects cron for skill-plugin Artifacts instead of dropping it", async () => {
    const root = tempRoot("jue-hermes-cron-plugin-");
    await expect(
      write({}, {
        artifactRoot: root,
        scope: "project",
        artifactKind: "skill-plugin",
        toolsConfig: { cron: cronJobs },
      }),
    ).rejects.toThrow("Hermes cron is only supported for workspace Artifacts");
  });
});
