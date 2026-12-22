import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";

import { confirm } from "../src/confirm";

describe("openclaw compatible-bundle confirmation", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("keeps unrelated home fixtures out of user workspace confirmation", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-user-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".codex-plugin"));
    fs.writeFileSync(path.join(root, ".codex-plugin", "plugin.json"), "{}");
    fs.writeFileSync(path.join(root, "openclaw.json"), "{}");
    await expect(confirm([], { scope: "user", artifactRoot: root })).resolves.toMatchObject({
      status: "unconfirmed", evidence: expect.stringContaining("user skills"),
    });
  });

  it("returns unconfirmed structural evidence when the native CLI is unavailable", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex-plugin", "plugin.json"),
      JSON.stringify({ name: "jue-bundle", version: "0.1.0", description: "fixture" }),
    );
    fs.mkdirSync(path.join(root, "hooks", "check"), { recursive: true });
    fs.writeFileSync(path.join(root, "hooks", "check", "HOOK.md"), "---\nname: check\n---\n");
    fs.writeFileSync(path.join(root, "hooks", "check", "handler.js"), "module.exports = {};\n");

    const originalPath = process.env.PATH;
    process.env.PATH = "";
    try {
      await expect(confirm([], { scope: "project", artifactRoot: root })).resolves.toMatchObject({
        target: "openclaw",
        status: "unconfirmed",
      });
    } finally {
      process.env.PATH = originalPath;
    }
  });

  it("confirms the generic plugin artifact through the compatible-bundle path", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-plugin-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex-plugin", "plugin.json"),
      JSON.stringify({ name: "jue-bundle", version: "0.1.0" }),
    );

    const originalPath = process.env.PATH;
    process.env.PATH = "";
    try {
      const result = await confirm([], {
        scope: "project",
        artifactRoot: root,
        artifactKind: "plugin",
      });
      expect(result).toMatchObject({ target: "openclaw", status: "unconfirmed" });
      expect(result.evidence).toContain("codex marker");
    } finally {
      process.env.PATH = originalPath;
    }
  });

  it.skipIf(process.platform === "win32").each([false, true])(
    "selects install arguments from the local CLI help (accept-capabilities: %s)",
    async (supported) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-help-"));
      roots.push(root);
      fs.mkdirSync(path.join(root, ".codex-plugin"));
      fs.writeFileSync(path.join(root, ".codex-plugin/plugin.json"), JSON.stringify({ name: "probe" }));
      fs.mkdirSync(path.join(root, "skills/review"), { recursive: true });
      fs.writeFileSync(path.join(root, "skills/review/SKILL.md"), "Review");
      const record = JSON.stringify({
        id: "probe", name: "probe", enabled: true, status: "loaded", format: "bundle", bundleFormat: "codex",
      });
      fs.writeFileSync(path.join(root, "openclaw"), `#!/bin/sh
case "$4" in
  install)
    if [ "$5" = "--help" ]; then echo "Options: ${supported ? "--accept-capabilities" : "--pin"}"; exit 0; fi
    case " $* " in
      *" --accept-capabilities "*) exit ${supported ? 0 : 1} ;;
      *) exit ${supported ? 1 : 0} ;;
    esac ;;
  list) echo '{"plugins":[${record}]}' ;;
  inspect) echo '{"plugin":${record}}' ;;
  *) exit 1 ;;
esac
`, { mode: 0o700 });
      const originalPath = process.env.PATH;
      process.env.PATH = root;
      try {
        const result = await confirm([], { scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" });
        expect(result.status, result.evidence).toBe("confirmed");
      } finally {
        process.env.PATH = originalPath;
      }
    },
  );

  it("fails when a bundle hook is missing its handler", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-invalid-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".claude-plugin", "plugin.json"),
      JSON.stringify({ name: "jue-bundle", version: "0.1.0" }),
    );
    fs.mkdirSync(path.join(root, "hooks", "broken"), { recursive: true });
    fs.writeFileSync(path.join(root, "hooks", "broken", "HOOK.md"), "---\nname: broken\n---\n");

    await expect(confirm([], { scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" })).resolves.toMatchObject({
      target: "openclaw",
      status: "failed",
    });
  });

  it("rejects a symlinked bundle marker before native CLI execution", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-link-"));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-outside-"));
    roots.push(root, outside);
    fs.mkdirSync(path.join(root, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(
      path.join(outside, "plugin.json"),
      JSON.stringify({ name: "jue-bundle", version: "0.1.0" }),
    );
    fs.symlinkSync(
      path.join(outside, "plugin.json"),
      path.join(root, ".codex-plugin", "plugin.json"),
    );

    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" }),
    ).resolves.toMatchObject({
      status: "failed",
      evidence: expect.stringContaining("contained regular"),
    });
  });
});
