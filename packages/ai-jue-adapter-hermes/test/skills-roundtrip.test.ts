import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

describe("hermes workspace skills key symmetry", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  function freshRoot(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jue-hermes-skills-${prefix}-`));
    roots.push(dir);
    return dir;
  }

  it("round-trips flat skill keys without adding a general/ prefix on read", async () => {
    const root = freshRoot("flat");
    const canonical: CanonicalDocument = {
      skills: {
        review: {
          name: "review",
          description: "Read the attached checklist",
          content: "Read references/checklist.md.",
          prompt: "Read references/checklist.md.",
          references: { "checklist.md": "# Checklist" },
        },
      },
    };

    const changes = await write(canonical, { scope: "project", artifactRoot: root });
    applyChangesOrThrow(root, changes);

    // On disk Hermes still keeps the verified 2-level `<category>/<name>/SKILL.md` layout.
    expect(fs.existsSync(path.join(root, "skills", "general", "review", "SKILL.md"))).toBe(true);
    expect(
      fs.existsSync(path.join(root, "skills", "general", "review", "references", "checklist.md")),
    ).toBe(true);

    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(Object.keys(roundTripped.skills ?? {})).toEqual(["review"]);
    expect(roundTripped.skills?.["general/review"]).toBeUndefined();
    expect(roundTripped).toEqual(canonical);

    // Second write with the same Canonical document is idempotent.
    const second = await write(canonical, { scope: "project", artifactRoot: root });
    expect(second).toEqual([]);
  });

  it("preserves explicit non-default <category>/<name> skill keys symmetrically", async () => {
    const root = freshRoot("categorized");
    const canonical: CanonicalDocument = {
      skills: {
        "software-development/plan": {
          name: "plan",
          description: "Identify the categorized skill",
          content: "Return the software-development skill marker.",
          prompt: "Return the software-development skill marker.",
        },
        jot: {
          name: "jot",
          description: "Identify the default category",
          content: "Return the general skill marker.",
          prompt: "Return the general skill marker.",
        },
      },
    };

    const changes = await write(canonical, { scope: "project", artifactRoot: root });
    applyChangesOrThrow(root, changes);

    expect(
      fs.existsSync(path.join(root, "skills", "software-development", "plan", "SKILL.md")),
    ).toBe(true);
    expect(fs.existsSync(path.join(root, "skills", "general", "jot", "SKILL.md"))).toBe(true);

    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(Object.keys(roundTripped.skills ?? {}).sort()).toEqual([
      "jot",
      "software-development/plan",
    ]);
    expect(roundTripped).toEqual(canonical);
  });

  it("reads pre-existing skills/general/<name> directories cleanly as flat keys", async () => {
    const root = freshRoot("existing-general");
    const legacyDir = path.join(root, "skills", "general", "legacy-skill");
    fs.mkdirSync(legacyDir, { recursive: true });
    // Exact byte shape produced by earlier Hermes writes for a flat skill key.
    fs.writeFileSync(
      path.join(legacyDir, "SKILL.md"),
      "---\ndescription: Pre-existing default-category skill\nname: legacy-skill\n---\n\nLegacy skill body.",
      "utf8",
    );

    const canonical = await read({ scope: "project", artifactRoot: root });
    expect(Object.keys(canonical.skills ?? {})).toEqual(["legacy-skill"]);
    expect(canonical.skills?.["legacy-skill"]).toEqual({
      name: "legacy-skill",
      description: "Pre-existing default-category skill",
      content: "Legacy skill body.",
      prompt: "Legacy skill body.",
    });

    // Re-writing the read Canonical back to the same workspace produces zero drift.
    const second = await write(canonical, { scope: "project", artifactRoot: root });
    expect(second).toEqual([]);
  });

  it("rejects colliding flat and general/<name> skill keys instead of silently overwriting", async () => {
    const root = freshRoot("collision");
    await expect(
      write(
        {
          skills: {
            review: { content: "Flat review", prompt: "Flat review" },
            "general/review": { content: "Default category review", prompt: "Default category review" },
          },
        },
        { scope: "project", artifactRoot: root },
      ),
    ).rejects.toThrow('both map to "skills/general/review"');
  });
});
