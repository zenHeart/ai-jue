import fs from "fs";
import os from "os";
import path from "path";
<<<<<<< HEAD
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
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

describe("codex hooks commandWindows roundtrip", () => {
  it("preserves commandWindows field-for-field across native -> canonical -> native roundtrip", async () => {
    const sourceRoot = tempDir("jue-codex-hooks-src-");
    const destRoot = tempDir("jue-codex-hooks-dst-");
    const nativeHooks = {
      hooks: {
        PreToolUse: [
          {
            matcher: "Bash",
            hooks: [
              {
                type: "command",
                command: "FOO=bar sh ./scripts/check.sh",
                commandWindows: "powershell -NoProfile -File .\\scripts\\check.ps1",
                async: true,
                timeout: 45,
              },
            ],
          },
        ],
        PostToolUse: [
          {
            matcher: "Write",
            hooks: [
              {
                type: "command",
                command: "NODE_ENV=test ./scripts/format.sh",
                commandWindows: "cmd /c \"set NODE_ENV=test && node scripts\\format.js\"",
              },
            ],
          },
          {
            matcher: "Edit",
            hooks: [
              {
                type: "command",
                command: "echo post-edit",
                timeout: 15,
=======
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

describe("Codex platform-specific hook commands", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  it("round-trips commandWindows without dropping the POSIX command", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-codex-hooks-"));
    roots.push(root);
    const canonical = {
      hooks: {
        PreToolUse: {
          matcher: "Write",
          type: "command",
          script: "FOO=bar node hook.js",
          scriptWindows: '$env:FOO="bar"; node hook.js',
        },
      },
    } as const;

    applyChangesOrThrow(root, await write(canonical, { artifactRoot: root, scope: "project" }));
    expect(
      JSON.parse(fs.readFileSync(path.join(root, ".codex", "hooks.json"), "utf8")),
    ).toMatchObject({
      hooks: {
        PreToolUse: [
          {
            hooks: [
              {
                command: canonical.hooks.PreToolUse.script,
                commandWindows: canonical.hooks.PreToolUse.scriptWindows,
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
              },
            ],
          },
        ],
      },
<<<<<<< HEAD
    };

    fs.mkdirSync(path.join(sourceRoot, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(sourceRoot, ".codex", "hooks.json"),
      JSON.stringify(nativeHooks, null, 2),
    );

    // 1. Native -> Canonical
    const canonical = await read({ scope: "project", artifactRoot: sourceRoot });
    expect(canonical.hooks).toEqual({
      PreToolUse: {
        matcher: "Bash",
        type: "command",
        script: "FOO=bar sh ./scripts/check.sh",
        commandWindows: "powershell -NoProfile -File .\\scripts\\check.ps1",
        async: true,
        timeout: 45,
      },
      PostToolUse: [
        {
          matcher: "Write",
          type: "command",
          script: "NODE_ENV=test ./scripts/format.sh",
          commandWindows: "cmd /c \"set NODE_ENV=test && node scripts\\format.js\"",
        },
        {
          matcher: "Edit",
          type: "command",
          script: "echo post-edit",
          timeout: 15,
        },
      ],
    });

    // 2. Canonical -> Native
    const changes = await write(canonical, {
      scope: "project",
      artifactRoot: destRoot,
      platform: "linux",
    });
    applyChangesOrThrow(destRoot, changes);

    const writtenNative = JSON.parse(
      fs.readFileSync(path.join(destRoot, ".codex", "hooks.json"), "utf8"),
    );
    expect(writtenNative).toEqual(nativeHooks);

    // 3. Read back equals first canonical & second write is idempotent
    const readBack = await read({ scope: "project", artifactRoot: destRoot });
    expect(readBack).toEqual(canonical);

    const secondWrite = await write(canonical, {
      scope: "project",
      artifactRoot: destRoot,
      platform: "linux",
    });
    expect(secondWrite).toEqual([]);
  });
});

describe("codex hooks Windows POSIX inline-env diagnostic warning", () => {
  it("warns on Windows when a hook command has a POSIX inline env prefix without commandWindows, without blocking write", async () => {
    const root = tempDir("jue-codex-win-warn-");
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
    expect(message).toContain("codex");
    expect(message).toContain("PreToolUse");
    expect(message).toContain("commandWindows");

    // Non-blocking: ArtifactChange is still generated and can be applied cleanly.
    expect(changes).toHaveLength(1);
    applyChangesOrThrow(root, changes);
    const written = JSON.parse(fs.readFileSync(path.join(root, ".codex", "hooks.json"), "utf8"));
    expect(written.hooks.PreToolUse[0].hooks[0].command).toBe("FOO=bar node ./scripts/check.js");
  });

  it("uses process.platform when writeContext.platform is omitted", async () => {
    setProcessPlatform("win32");
    const root = tempDir("jue-codex-win-proc-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const changes = await write(
      {
        hooks: {
          PreToolUse: "NODE_ENV=production node ./scripts/check.js",
        },
      },
      {
        scope: "project",
        artifactRoot: root,
        language: "en",
      },
    );

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain("windows-posix-inline-env");
    expect(changes).toHaveLength(1);
  });

  it("does not warn on Windows when commandWindows is provided", async () => {
    const root = tempDir("jue-codex-win-ok-");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const canonical: CanonicalDocument = {
      hooks: {
        PreToolUse: {
          matcher: "Bash",
          type: "command",
          script: "FOO=bar sh ./scripts/check.sh",
          commandWindows: "powershell -NoProfile -File .\\scripts\\check.ps1",
        },
      },
    };

    const changes = await write(canonical, {
      scope: "project",
      artifactRoot: root,
      platform: "win32",
      language: "en",
    });

    expect(warnSpy).not.toHaveBeenCalled();
    applyChangesOrThrow(root, changes);
    const written = JSON.parse(fs.readFileSync(path.join(root, ".codex", "hooks.json"), "utf8"));
    expect(written.hooks.PreToolUse[0].hooks[0]).toEqual({
      type: "command",
      command: "FOO=bar sh ./scripts/check.sh",
      commandWindows: "powershell -NoProfile -File .\\scripts\\check.ps1",
    });
  });

  it("does not warn on non-Windows platforms or for commands without POSIX inline env prefixes", async () => {
    const root = tempDir("jue-codex-no-warn-");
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
=======
    });
    await expect(read({ artifactRoot: root, scope: "project" })).resolves.toMatchObject(canonical);
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  });
});
