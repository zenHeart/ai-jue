import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

const tempDirs: string[] = [];
const originalPlatform = process.platform;

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function setProcessPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, "platform", {
    value: platform,
    configurable: true,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  setProcessPlatform(originalPlatform);
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("claude-code hooks Windows POSIX inline-env diagnostic warning", () => {
  it("warns on Windows when writing a POSIX inline env hook command without blocking write", async () => {
    const root = tempDir("jue-claude-win-warn-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const canonical: CanonicalDocument = {
      hooks: {
        PreToolUse: {
          matcher: "Bash",
          type: "command",
          script: "FOO=bar node ./scripts/check.js",
        },
      },
    };

    const changes = await write(canonical, {
      scope: "project",
      artifactRoot: root,
      platform: "win32",
      language: "en",
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const message = String(warnSpy.mock.calls[0]?.[0]);
    expect(message).toContain("windows-posix-inline-env");
    expect(message).toContain("claude-code");
    expect(message).toContain("PreToolUse");

    // Non-blocking: .claude/settings.json is still produced cleanly.
    expect(changes).toHaveLength(1);
    applyChangesOrThrow(root, changes);
    const settings = JSON.parse(
      fs.readFileSync(path.join(root, ".claude", "settings.json"), "utf8"),
    );
    expect(settings.hooks.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: "FOO=bar node ./scripts/check.js",
    });
  });

  it.each(["project", "plugin"] as const)("diagnoses the command projected on Windows for %s", async (artifactKind) => {
    setProcessPlatform("win32");
    const root = tempDir("jue-claude-win-cmdwin-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const changes = await write({
      hooks: {
        PostToolUse: [
          { script: "MODE=test lint.sh", commandWindows: "node lint.js" },
          { script: "node check.js", commandWindows: "MODE=sample node check.js" },
          { script: "MODE=other node fallback.js", commandWindows: "  " },
        ],
      },
    }, { scope: "project", artifactRoot: root, artifactKind, language: "en" });
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy.mock.calls[0][0]).toContain("PostToolUse[1]");
    expect(warnSpy.mock.calls[1][0]).toContain("PostToolUse[2]");
    expect(JSON.stringify(warnSpy.mock.calls)).not.toMatch(/MODE=|sample|other/);
    applyChangesOrThrow(root, changes);
    const file = artifactKind === "project" ? ".claude/settings.json" : "hooks/hooks.json";
    const entries = JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).hooks.PostToolUse;
    expect(entries.map((entry: { hooks: unknown[] }) => entry.hooks[0])).toEqual([
      { type: "command", command: "node lint.js" },
      { type: "command", command: "MODE=sample node check.js" },
      { type: "command", command: "MODE=other node fallback.js" },
    ]);
  });

  it("uses process.platform when writeContext.platform is omitted", async () => {
    setProcessPlatform("win32");
    const root = tempDir("jue-claude-win-proc-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const changes = await write(
      {
        hooks: {
          PreToolUse: "FOO=bar node ./scripts/check.js",
        },
      },
      { scope: "project", artifactRoot: root, language: "en" },
    );

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("windows-posix-inline-env");
    expect(changes).toHaveLength(1);
  });

  it("does not warn on non-Windows platforms or when command has no POSIX inline env prefix", async () => {
    const root = tempDir("jue-claude-no-warn-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    await write(
      {
        hooks: {
          PreToolUse: {
            type: "command",
            script: "FOO=bar node ./scripts/check.js",
          },
        },
      },
      { scope: "project", artifactRoot: root, platform: "linux" },
    );

    await write(
      {
        hooks: {
          PreToolUse: {
            type: "command",
            script: "node ./scripts/check.js",
          },
        },
      },
      { scope: "project", artifactRoot: root, platform: "win32" },
    );

    expect(warnSpy).not.toHaveBeenCalled();
  });
});
