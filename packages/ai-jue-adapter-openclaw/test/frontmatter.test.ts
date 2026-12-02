import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { hooks } from "../src/capabilities/hooks";

const roots: string[] = [];
function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-frontmatter-"));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function writeHook(root: string, content: string): void {
  const dir = path.join(root, "hooks", "demo");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "HOOK.md"), content);
}

describe("openclaw hooks frontmatter", () => {
  it("uses the canonical BOM/CRLF parser", () => {
    const root = tempDir();
    writeHook(
      root,
      "\uFEFF---\r\ndescription: Demo\r\nmetadata:\r\n  openclaw:\r\n    events: [PostToolUse]\r\n---\r\nBody",
    );
    expect(hooks().read(root)?.PostToolUse).toMatchObject({
      description: "Demo",
      body: "Body",
      type: "handler",
    });
  });

  it("rejects explicit null frontmatter", () => {
    const root = tempDir();
    writeHook(root, "---\nnull\n---\nBody");
    expect(() => hooks().read(root)).toThrow("YAML frontmatter must be a mapping");
  });

  it("does not echo invalid YAML source values", () => {
    const root = tempDir();
    const sensitiveMarker = "fake-secret-value-test-fixture";
    writeHook(root, `---\napiToken: [${sensitiveMarker}\n---\nBody`);
    let message = "";
    try {
      hooks().read(root);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("Invalid YAML frontmatter");
    expect(message).not.toContain(sensitiveMarker);
  });
});
