import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, mergedJsonFile, type CanonicalDocument } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

const testBundleWriter = async (canonical: CanonicalDocument, context: { artifactRoot: string; scope: "project" | "user" }) => {
  if (!canonical.mcp) return [];
  return mergedJsonFile<Record<string, unknown>>({
    filePath: (root) => path.join(root, ".mcp.json"),
    key: "mcpServers",
    toCanonical: (value) => value as Record<string, unknown>,
    toNative: (value) => value,
  }).write(context.artifactRoot, canonical.mcp.servers ?? {}, "test", context.scope);
};

function assertValidJsSyntax(filePath: string): void {
  execFileSync(process.execPath, ["--check", filePath], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("openclaw hooks shell wrapper and handler preservation", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  function freshRoot(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jue-openclaw-hooks-${prefix}-`));
    roots.push(dir);
    return dir;
  }

  it("wraps canonical shell command hooks into valid JS passing node --check and round-trips", async () => {
    const root = freshRoot("shell");
    const canonical: CanonicalDocument = {
      hooks: {
        PostToolUse: {
          matcher: "Edit|Write",
          type: "command",
          script: "npm test",
          timeout: 30,
        },
      },
    };

    const changes = await write(canonical, { scope: "project", artifactRoot: root });
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "PostToolUse", "handler.js");
    expect(fs.existsSync(handlerPath)).toBe(true);
    const handlerSource = fs.readFileSync(handlerPath, "utf8");
    expect(handlerSource).not.toBe("npm test");
    expect(handlerSource).toContain("child_process");
    expect(handlerSource).toContain('"npm test"');
    assertValidJsSyntax(handlerPath);

    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(roundTripped.hooks?.PostToolUse).toMatchObject({
      type: "command",
      script: "npm test",
      timeout: 30,
      name: "PostToolUse",
    });

    // Re-writing the round-tripped Canonical document is idempotent.
    const second = await write(roundTripped, { scope: "project", artifactRoot: root });
    expect(second).toEqual([]);
  });

  it("executes generated shell wrapper with event stdin forwarding and stdout capture", async () => {
    const root = freshRoot("exec");
    const nodeCmd = [
      JSON.stringify(process.execPath),
      "-e",
      JSON.stringify(
        "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const e=JSON.parse(d||'{}');console.log(e.type+':'+(process.env.OPENCLAW_HOOK_EVENT||'')+':'+e.payload);});",
      ),
    ].join(" ");

    const changes = await write(
      {
        hooks: {
          PostToolUse: {
            type: "command",
            script: nodeCmd,
          },
        },
      },
      { scope: "project", artifactRoot: root },
    );
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "PostToolUse", "handler.js");
    assertValidJsSyntax(handlerPath);

    delete require.cache[require.resolve(handlerPath)];
    const handler = require(handlerPath) as (event: Record<string, unknown>) => Promise<void>;
    expect(typeof handler).toBe("function");

    const event = { type: "PostToolUse", payload: "hello", messages: [] as string[] };
    await handler(event);
    expect(event.messages).toEqual(["PostToolUse:PostToolUse:hello"]);
  });

  it("rejects rather than swallowing non-zero exit codes in generated shell hooks", async () => {
    const root = freshRoot("nonzero");
    const failCmd = `${JSON.stringify(process.execPath)} -e "process.stderr.write('boom');process.exit(2)"`;

    const changes = await write(
      {
        hooks: {
          PreToolUse: { type: "command", script: failCmd },
        },
      },
      { scope: "project", artifactRoot: root },
    );
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "PreToolUse", "handler.js");
    assertValidJsSyntax(handlerPath);

    delete require.cache[require.resolve(handlerPath)];
    const handler = require(handlerPath) as (event: Record<string, unknown>) => Promise<void>;
    await expect(handler({ type: "PreToolUse", messages: [] })).rejects.toThrow("boom");
  });

  it("handles string shorthand, multi-command arrays, and shell export commands safely", async () => {
    const root = freshRoot("variants");
    const echoOne = `${JSON.stringify(process.execPath)} -e "console.log('one')"`;
    const echoTwo = `${JSON.stringify(process.execPath)} -e "console.log('two')"`;

    const canonical: CanonicalDocument = {
      hooks: {
        PreToolUse: "export NODE_ENV=test && npm test",
        PostToolUse: [
          { type: "command", script: echoOne },
          { type: "command", script: echoTwo },
        ],
      },
    };

    const changes = await write(canonical, { scope: "project", artifactRoot: root });
    applyChangesOrThrow(root, changes);

    const prePath = path.join(root, "hooks", "PreToolUse", "handler.js");
    const postPath = path.join(root, "hooks", "PostToolUse", "handler.js");
    assertValidJsSyntax(prePath);
    assertValidJsSyntax(postPath);

    // Execute multi-command array handler and assert commands run in order.
    delete require.cache[require.resolve(postPath)];
    const postHandler = require(postPath) as (event: Record<string, unknown>) => Promise<void>;
    const event = { type: "PostToolUse", messages: [] as string[] };
    await postHandler(event);
    expect(event.messages).toEqual(["one", "two"]);

    // Round-trip preserves shell command texts verbatim.
    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(roundTripped.hooks?.PreToolUse).toMatchObject({
      type: "command",
      script: "export NODE_ENV=test && npm test",
    });
    expect(Array.isArray(roundTripped.hooks?.PostToolUse)).toBe(true);
    const postEntries = roundTripped.hooks?.PostToolUse as Array<{ script: string; type: string }>;
    expect(postEntries.map((entry) => entry.script)).toEqual([echoOne, echoTwo]);
  });

  it("preserves native CommonJS handler modules verbatim without double-wrapping", async () => {
    const root = freshRoot("native-js");
    const nativeJs = [
      "module.exports = async function handler(event) {",
      '  event.messages.push("NATIVE-OK");',
      "};",
      "",
    ].join("\n");

    const changes = await write(
      {
        hooks: {
          "command:new": {
            type: "command",
            script: nativeJs,
            name: "native_hook",
          },
        },
      },
      { scope: "project", artifactRoot: root },
    );
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "native_hook", "handler.js");
    assertValidJsSyntax(handlerPath);
    expect(fs.readFileSync(handlerPath, "utf8")).toBe(nativeJs);

    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(roundTripped.hooks?.["command:new"]).toMatchObject({
      type: "handler",
      script: nativeJs,
      name: "native_hook",
    });
  });

  it("falls back to native handler preservation when a generated handler.js is hand-edited", async () => {
    const root = freshRoot("hand-edited");
    const changes = await write(
      {
        hooks: {
          PostToolUse: { type: "command", script: "npm test" },
        },
      },
      { scope: "project", artifactRoot: root },
    );
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "PostToolUse", "handler.js");
    const customized = `${fs.readFileSync(handlerPath, "utf8")}// user custom edit\n`;
    fs.writeFileSync(handlerPath, customized, "utf8");
    assertValidJsSyntax(handlerPath);

    const roundTripped = await read({ scope: "project", artifactRoot: root });
    expect(roundTripped.hooks?.PostToolUse).toMatchObject({
      type: "handler",
      script: customized,
    });
  });

  it("emits syntactically valid handler.js in compatible-bundle mode for shell hooks", async () => {
    const root = freshRoot("bundle");
    const changes = await write(
      {
        hooks: {
          PostToolUse: {
            matcher: "Edit|Write",
            type: "command",
            script: "npm test",
          },
        },
      },
      {
        scope: "project",
        artifactRoot: root,
        artifactKind: "compatible-bundle",
        pluginManifest: { name: "jue-hook-bundle", version: "0.1.0" },
        artifactWriter: testBundleWriter,
      },
    );
    applyChangesOrThrow(root, changes);

    const handlerPath = path.join(root, "hooks", "PostToolUse", "handler.js");
    expect(fs.existsSync(handlerPath)).toBe(true);
    assertValidJsSyntax(handlerPath);
  });
});
