import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { rules } from "../src/capabilities/rules";

const roots: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-frontmatter-"));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function writeRule(root: string, content: string): void {
  const dir = path.join(root, ".cursor", "rules");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "demo.mdc"), content);
}

describe("cursor rules frontmatter", () => {
  it("uses the canonical BOM/CRLF parser and Adapter trim contract", () => {
    const root = tempDir();
    writeRule(root, "\uFEFF---\r\ndescription: Demo\r\n---\r\n  Body  \r\n");
    expect(rules("project").read(root)).toEqual({
      demo: { description: "Demo", content: "Body", prompt: "Body" },
    });
  });

  it("rejects explicit null frontmatter", () => {
    const root = tempDir();
    writeRule(root, "---\nnull\n---\nBody");
    expect(() => rules("project").read(root)).toThrow("YAML frontmatter must be a mapping");
  });

  it("does not echo invalid YAML source values", () => {
    const root = tempDir();
    const sensitiveMarker = "fake-secret-value-test-fixture";
    writeRule(root, `---\napiToken: [${sensitiveMarker}\n---\nBody`);
    let message = "";
    try {
      rules("project").read(root);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("Invalid YAML frontmatter");
    expect(message).not.toContain(sensitiveMarker);
  });
});
