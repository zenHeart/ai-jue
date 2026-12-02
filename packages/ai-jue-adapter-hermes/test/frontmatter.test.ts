import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { skills } from "../src/capabilities/skills";

const roots: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-frontmatter-"));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function writeSkill(root: string, content: string): void {
  const dir = path.join(root, "skills", "general", "demo");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), content);
}

describe("hermes skills frontmatter", () => {
  it("uses the canonical BOM/CRLF parser and Adapter trim contract", () => {
    const root = tempDir();
    writeSkill(root, "\uFEFF---\r\ndescription: Demo\r\n---\r\n  Body  \r\n");
    expect(skills().read(root)).toEqual({
      demo: { description: "Demo", content: "Body", prompt: "Body" },
    });
  });

  it("rejects explicit null frontmatter", () => {
    const root = tempDir();
    writeSkill(root, "---\n~\n---\nBody");
    expect(() => skills().read(root)).toThrow("YAML frontmatter must be a mapping");
  });

  it("does not echo invalid YAML source values", () => {
    const root = tempDir();
    const sensitiveMarker = "fake-secret-value-test-fixture";
    writeSkill(root, `---\napiToken: [${sensitiveMarker}\n---\nBody`);
    let message = "";
    try {
      skills().read(root);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("Invalid YAML frontmatter");
    expect(message).not.toContain(sensitiveMarker);
  });
});
