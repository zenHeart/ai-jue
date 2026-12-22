import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("child_process")>();
  const execFileSync = vi.fn(actual.execFileSync);
  return {
    ...actual,
    default: { ...actual, execFileSync },
    execFileSync,
  };
});

import { execFileSync } from "child_process";
import { confirm } from "../src/confirm";
import { MANAGED_INIT_SOURCE } from "../src/capabilities/layout";

describe("hermes skill-plugin confirmation", () => {
  const roots: string[] = [];
  afterEach(async () => {
    const actual = await vi.importActual<typeof import("child_process")>("child_process");
    vi.mocked(execFileSync).mockReset();
    vi.mocked(execFileSync).mockImplementation(actual.execFileSync as any);
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("validates only the Hermes workspace when the home also has a plugin", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-user-"));
    roots.push(root);
    fs.mkdirSync(path.join(root, ".hermes"));
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: fixture\n");
    fs.writeFileSync(path.join(root, "__init__.py"), MANAGED_INIT_SOURCE);
    vi.mocked(execFileSync).mockReturnValue("OK");
    await confirm([], { artifactRoot: root, scope: "user" });
    expect(vi.mocked(execFileSync).mock.calls.map(([cmd, args]) => [cmd, args]))
      .toEqual([["tirith", ["config", "validate", path.join(root, ".hermes")]]]);
  });

  it("keeps a valid structure unconfirmed when the Hermes CLI is unavailable", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-confirm-"));
    const emptyPath = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-empty-path-"));
    roots.push(root, emptyPath);
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: jue-skills\nversion: 0.1.0\n");
    fs.writeFileSync(path.join(root, "__init__.py"), MANAGED_INIT_SOURCE);
    fs.mkdirSync(path.join(root, "skills", "demo"), { recursive: true });
    fs.writeFileSync(path.join(root, "skills", "demo", "SKILL.md"), "---\nname: demo\n---\nDemo\n");
    const originalPath = process.env.PATH;
    process.env.PATH = emptyPath;
    try {
      await expect(confirm([], { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" })).resolves.toMatchObject({
        target: "hermes",
        status: "unconfirmed",
      });
    } finally {
      process.env.PATH = originalPath;
    }
  });

  it("fails a skill directory without SKILL.md", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-confirm-invalid-"));
    roots.push(root);
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: jue-skills\nversion: 0.1.0\n");
    fs.writeFileSync(path.join(root, "__init__.py"), MANAGED_INIT_SOURCE);
    fs.mkdirSync(path.join(root, "skills", "broken"), { recursive: true });

    await expect(confirm([], { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" })).resolves.toMatchObject({
      target: "hermes",
      status: "failed",
    });
  });

  it("rejects a symlinked manifest before native CLI execution", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-confirm-link-"));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-confirm-outside-"));
    roots.push(root, outside);
    fs.writeFileSync(path.join(outside, "plugin.yaml"), "name: jue-skills\nversion: 0.1.0\n");
    fs.symlinkSync(path.join(outside, "plugin.yaml"), path.join(root, "plugin.yaml"));
    fs.writeFileSync(path.join(root, "__init__.py"), MANAGED_INIT_SOURCE);

    await expect(confirm([], { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" })).resolves.toMatchObject({
      status: "failed",
      evidence: expect.stringContaining("contained regular"),
    });
  });

  it("reports workspace confirmation as unavailable when tirith is not installed", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-workspace-"));
    const emptyPath = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-path-"));
    roots.push(root, emptyPath);
    const originalPath = process.env.PATH;
    process.env.PATH = emptyPath;
    try {
      await expect(
        confirm([], { scope: "project", artifactRoot: root, artifactKind: "workspace" }),
      ).resolves.toMatchObject({
        target: "hermes",
        status: "unconfirmed",
        evidence: expect.stringContaining("not available on PATH"),
      });
    } finally {
      process.env.PATH = originalPath;
    }
  });

  it("matches installed plugin identity structurally rather than by JSON substring", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-inv-"));
    roots.push(root);
    fs.writeFileSync(path.join(root, "plugin.yaml"), "name: demo\nversion: 0.1.0\n");
    fs.writeFileSync(path.join(root, "__init__.py"), MANAGED_INIT_SOURCE);

    // Substring-only match in another plugin name / description must fail.
    vi.mocked(execFileSync).mockImplementation(((file: string, args?: readonly string[]) => {
      if (file === "hermes" && args?.[1] === "list") {
        return JSON.stringify({
          plugins: [{ name: "other-demo-plugin", description: "mentions demo" }],
        });
      }
      return "";
    }) as any);

    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" }),
    ).resolves.toMatchObject({
      target: "hermes",
      status: "failed",
      evidence: expect.stringContaining("missing the installed identity"),
    });

    // Exact structured entry must pass.
    vi.mocked(execFileSync).mockImplementation(((file: string, args?: readonly string[]) => {
      if (file === "hermes" && args?.[1] === "list") {
        return JSON.stringify({ plugins: [{ name: "demo", version: "0.1.0" }] });
      }
      return "";
    }) as any);

    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "skill-plugin" }),
    ).resolves.toMatchObject({
      target: "hermes",
      status: "confirmed",
    });
  });

  it("does not false-positive when tirith exit-0 output contains error/fail in config names or '0 errors'", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-error-handler-"));
    roots.push(root);
    vi.mocked(execFileSync).mockReturnValueOnce(
      "Validated /tmp/failover/error-handler/config.yaml: OK (0 errors, 0 failures)\n" as any,
    );

    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "workspace" }),
    ).resolves.toMatchObject({
      target: "hermes",
      status: "confirmed",
    });
  });

  it("fails when tirith exit-0 output reports an explicit validation error or invalid JSON status", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-hermes-tirith-fail-"));
    roots.push(root);

    vi.mocked(execFileSync).mockReturnValueOnce("error: unknown field in config.yaml\n" as any);
    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "workspace" }),
    ).resolves.toMatchObject({
      target: "hermes",
      status: "failed",
    });

    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify({ valid: false, errors: ["bad key"] }) as any);
    await expect(
      confirm([], { scope: "project", artifactRoot: root, artifactKind: "workspace" }),
    ).resolves.toMatchObject({
      target: "hermes",
      status: "failed",
    });
  });
});
