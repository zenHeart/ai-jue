import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type Adapter, type CanonicalDocument } from "ai-jue-core";
import claudeExtension from "../../ai-jue-adapter-claude/src/index";
import codexExtension from "../../ai-jue-adapter-codex/src/index";
import cursorExtension from "../../ai-jue-adapter-cursor/src/index";
import hermesExtension from "../../ai-jue-adapter-hermes/src/index";
import openclawExtension from "../../ai-jue-adapter-openclaw/src/index";

const claudeAdapter = claudeExtension.adapters[0];
const codexAdapter = codexExtension.adapters[0];
const cursorAdapter = cursorExtension.adapters[0];
const hermesAdapter = hermesExtension.adapters[0];
const openclawAdapter = openclawExtension.adapters[0];

type CoreTargetName = "claude" | "codex" | "cursor";

const CORE_ADAPTERS: Record<CoreTargetName, Adapter> = {
  claude: claudeAdapter,
  codex: codexAdapter,
  cursor: cursorAdapter,
};

/**
 * Portable Canonical fixture covering every atomic Capability plus global
 * context. Claude and Cursor project all six capabilities; Codex projects
 * the three-target common subset (`context`, `skills`, `agents`, `hooks`).
 */
const PORTABLE_CANONICAL: CanonicalDocument = {
  context: {
    global: "Shared portable project instructions.",
  },
  rules: {
    style: {
      description: "Style guide",
      globs: ["src/**/*.ts"],
      alwaysApply: true,
      content: "Use strict TypeScript types.",
      prompt: "Use strict TypeScript types.",
    },
  },
  commands: {
    test: {
      name: "test",
      description: "Run tests",
      triggers: ["/test"],
      content: "Run the full unit test suite.",
      prompt: "Run the full unit test suite.",
    },
  },
  skills: {
    review: {
      name: "review",
      description: "Review code changes",
      "allowed-tools": ["Read", "Grep"],
      content: "Inspect the diff for regressions.",
      prompt: "Inspect the diff for regressions.",
      references: {
        "guide.md": "# Review checklist",
      },
      scripts: {
        "check.mjs": "export default true;\n",
      },
    },
  },
  agents: {
    reviewer: {
      description: "Code reviewer",
      skills: ["review"],
      content: "Review pull requests thoroughly.",
      prompt: "Review pull requests thoroughly.",
    },
  },
  hooks: {
    PostToolUse: {
      matcher: "Edit|Write",
      type: "command",
      script: "npm test",
      async: true,
      timeout: 30,
    },
    UserPromptSubmit: {
      type: "command",
      script: "echo submit-check",
    },
  },
  mcp: {
    servers: {
      demo: {
        command: "node",
        args: ["server.js"],
        env: { TOKEN: "${DEMO_TOKEN}" },
      },
    },
  },
};

const PRIVATE_SENTINELS = [
  "PRIVATE_UNMANAGED_PROSE",
  "statusLine",
  "permissions",
  "temperature",
  "private-cursor-dist",
  "approval_policy",
  "sandbox_mode",
];

/**
 * Seeds target-private settings and unmanaged user prose in `dir` before `write`
 * and `read`, so cross-conversion assertions prove target-private fields never
 * leak into Canonical or propagate into the destination Adapter.
 */
async function writeWithPrivateSettings(
  target: CoreTargetName,
  canonical: CanonicalDocument,
  dir: string,
): Promise<void> {
  if (target === "claude") {
    fs.writeFileSync(path.join(dir, "CLAUDE.md"), "PRIVATE_UNMANAGED_PROSE_CLAUDE\n", "utf8");
    const changes = await claudeAdapter.write(canonical, {
      artifactRoot: dir,
      scope: "project",
      toolsConfig: {
        permissions: { allow: ["Read"] },
        statusLine: { type: "command", command: "./status.sh" },
      },
    });
    applyChangesOrThrow(dir, changes);
    const settings = JSON.parse(
      fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8"),
    );
    expect(settings.permissions).toEqual({ allow: ["Read"] });
    expect(settings.statusLine).toEqual({ type: "command", command: "./status.sh" });
    return;
  }

  if (target === "cursor") {
    fs.writeFileSync(path.join(dir, "AGENTS.md"), "PRIVATE_UNMANAGED_PROSE_CURSOR\n", "utf8");
    const changes = await cursorAdapter.write(canonical, {
      artifactRoot: dir,
      scope: "project",
      toolsConfig: {
        temperature: 0.3,
        ignore: ["private-cursor-dist/"],
      },
    });
    applyChangesOrThrow(dir, changes);
    const settings = JSON.parse(
      fs.readFileSync(path.join(dir, ".cursor", "settings.json"), "utf8"),
    );
    expect(settings.temperature).toBe(0.3);
    expect(fs.existsSync(path.join(dir, ".cursorignore"))).toBe(true);
    return;
  }

  // Codex: seed private TOML settings and unmanaged prose in AGENTS.md.
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "PRIVATE_UNMANAGED_PROSE_CODEX\n", "utf8");
  fs.mkdirSync(path.join(dir, ".codex"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, ".codex", "config.toml"),
    'approval_policy = "on-request"\nsandbox_mode = "workspace-write"\n',
    "utf8",
  );
  const changes = await codexAdapter.write(canonical, {
    artifactRoot: dir,
    scope: "project",
  });
  applyChangesOrThrow(dir, changes);
}

/**
 * Normalizes target-default metadata that carries identical semantics across
 * Adapters (such as implicit vs explicit `name === key` on agents/commands and
 * Cursor's default `type: "stdio"` on command-based MCP servers) without hiding
 * any key drift or semantic divergence.
 */
function normalizePortableProjection(
  doc: CanonicalDocument,
  includeFullSix: boolean,
): Record<string, unknown> {
  const projected: Record<string, unknown> = {
    context: doc.context,
    skills: doc.skills,
    agents: doc.agents
      ? Object.fromEntries(
          Object.entries(doc.agents).map(([key, agent]) => {
            const { name, ...rest } = agent as Record<string, unknown>;
            return [key, { ...rest, effectiveName: typeof name === "string" && name ? name : key }];
          }),
        )
      : undefined,
    hooks: doc.hooks,
  };

  if (includeFullSix) {
    projected.rules = doc.rules;
    projected.commands = doc.commands
      ? Object.fromEntries(
          Object.entries(doc.commands).map(([key, command]) => {
            const { name, ...rest } = command as Record<string, unknown>;
            return [key, { ...rest, effectiveName: typeof name === "string" && name ? name : key }];
          }),
        )
      : undefined;
    projected.mcp = doc.mcp?.servers
      ? {
          servers: Object.fromEntries(
            Object.entries(doc.mcp.servers).map(([name, server]) => {
              const record = server as Record<string, unknown>;
              const { type, ...rest } = record;
              const normalizedType =
                type ?? (typeof record.command === "string" ? "stdio" : undefined);
              return [name, { ...rest, ...(normalizedType ? { type: normalizedType } : {}) }];
            }),
          ),
        }
      : undefined;
  }

  return projected;
}

function collectFilesRecursively(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursively(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

describe("cross-adapter conversion regressions (A.write -> A.read -> B.write -> B.read)", () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
    roots.length = 0;
  });

  function freshDir(label: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jue-cross-${label}-`));
    roots.push(dir);
    return dir;
  }

  const corePairs: Array<{ from: CoreTargetName; to: CoreTargetName; fullSix: boolean }> = [
    { from: "codex", to: "claude", fullSix: false },
    { from: "claude", to: "cursor", fullSix: true },
    { from: "cursor", to: "claude", fullSix: true },
    { from: "claude", to: "codex", fullSix: false },
    { from: "cursor", to: "codex", fullSix: false },
    { from: "codex", to: "cursor", fullSix: false },
  ];

  it.each(corePairs)(
    "preserves portable semantics without key drift or private leakage: $from -> $to",
    async ({ from, to, fullSix }) => {
      const dirA = freshDir(`${from}-src`);
      const dirB = freshDir(`${to}-dst`);
      const adapterA = CORE_ADAPTERS[from];
      const adapterB = CORE_ADAPTERS[to];

      // 1. Write portable fixture + target-private config into A, then read back canonical1.
      await writeWithPrivateSettings(from, PORTABLE_CANONICAL, dirA);
      const canonical1 = await adapterA.read({ artifactRoot: dirA, scope: "project" });

      // 2. Write canonical1 into B, apply changes, then read back canonical2.
      const changesB = await adapterB.write(canonical1, { artifactRoot: dirB, scope: "project" });
      expect(changesB.length).toBeGreaterThan(0);
      applyChangesOrThrow(dirB, changesB);
      const canonical2 = await adapterB.read({ artifactRoot: dirB, scope: "project" });

      // 3. Assert key sets do not drift across the common supported subset.
      expect(Object.keys(canonical2.skills ?? {})).toEqual(Object.keys(canonical1.skills ?? {}));
      expect(Object.keys(canonical2.skills ?? {})).toEqual(["review"]);
      expect(Object.keys(canonical2.agents ?? {})).toEqual(Object.keys(canonical1.agents ?? {}));
      expect(Object.keys(canonical2.agents ?? {})).toEqual(["reviewer"]);
      expect(Object.keys(canonical2.hooks ?? {}).sort()).toEqual(
        Object.keys(canonical1.hooks ?? {}).sort(),
      );
      expect(Object.keys(canonical2.hooks ?? {}).sort()).toEqual([
        "PostToolUse",
        "UserPromptSubmit",
      ]);

      if (fullSix) {
        expect(Object.keys(canonical2.rules ?? {})).toEqual(["style"]);
        expect(Object.keys(canonical2.commands ?? {})).toEqual(["test"]);
        expect(Object.keys(canonical2.mcp?.servers ?? {})).toEqual(["demo"]);
      }

      // 4. Assert semantic equivalence between canonical1 and canonical2 on the portable subset.
      expect(normalizePortableProjection(canonical2, fullSix)).toEqual(
        normalizePortableProjection(canonical1, fullSix),
      );

      // 5. Assert target-private fields and unmanaged prose never leak into Canonical or dirB.
      expect((canonical1 as Record<string, unknown>).tools).toBeUndefined();
      expect((canonical2 as Record<string, unknown>).tools).toBeUndefined();
      const serialized1 = JSON.stringify(canonical1);
      const serialized2 = JSON.stringify(canonical2);
      const allTargetBText = collectFilesRecursively(dirB)
        .map((filePath) => fs.readFileSync(filePath, "utf8"))
        .join("\n");

      for (const sentinel of PRIVATE_SENTINELS) {
        expect(serialized1).not.toContain(sentinel);
        expect(serialized2).not.toContain(sentinel);
        expect(allTargetBText).not.toContain(sentinel);
      }

      // 6. Writing canonical1 into B a second time must be idempotent.
      const secondWriteB = await adapterB.write(canonical1, {
        artifactRoot: dirB,
        scope: "project",
      });
      expect(secondWriteB).toEqual([]);
    },
  );

  it("converts Claude/Codex shell hooks into syntactically valid OpenClaw handler.js without losing command semantics", async () => {
    const dirClaude = freshDir("claude-hooks");
    const dirOpenClaw = freshDir("openclaw-hooks");
    const dirClaudeBack = freshDir("claude-hooks-back");

    applyChangesOrThrow(
      dirClaude,
      await claudeAdapter.write(PORTABLE_CANONICAL, { artifactRoot: dirClaude, scope: "project" }),
    );
    const canonical1 = await claudeAdapter.read({ artifactRoot: dirClaude, scope: "project" });

    applyChangesOrThrow(
      dirOpenClaw,
      await openclawAdapter.write(canonical1, { artifactRoot: dirOpenClaw, scope: "project" }),
    );

    // Every emitted handler.js must pass Node syntax verification (`node --check`).
    for (const eventName of ["PostToolUse", "UserPromptSubmit"]) {
      const handlerPath = path.join(dirOpenClaw, "hooks", eventName, "handler.js");
      expect(fs.existsSync(handlerPath)).toBe(true);
      execFileSync(process.execPath, ["--check", handlerPath], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    }

    const canonical2 = await openclawAdapter.read({ artifactRoot: dirOpenClaw, scope: "project" });
    expect(Object.keys(canonical2.hooks ?? {}).sort()).toEqual([
      "PostToolUse",
      "UserPromptSubmit",
    ]);
    expect(canonical2.hooks?.PostToolUse).toMatchObject({
      type: "command",
      script: "npm test",
      timeout: 30,
    });
    expect(canonical2.hooks?.UserPromptSubmit).toMatchObject({
      type: "command",
      script: "echo submit-check",
    });

    // Converting back to Claude retains the shell command and event keys.
    applyChangesOrThrow(
      dirClaudeBack,
      await claudeAdapter.write(canonical2, { artifactRoot: dirClaudeBack, scope: "project" }),
    );
    const canonical3 = await claudeAdapter.read({ artifactRoot: dirClaudeBack, scope: "project" });
    expect(Object.keys(canonical3.hooks ?? {}).sort()).toEqual([
      "PostToolUse",
      "UserPromptSubmit",
    ]);
    expect(canonical3.hooks?.PostToolUse).toMatchObject({
      type: "command",
      script: "npm test",
      timeout: 30,
    });
    expect(canonical3.hooks?.UserPromptSubmit).toMatchObject({
      type: "command",
      script: "echo submit-check",
    });
  });

  it("converts flat skills through Hermes without introducing a general/ key prefix (Claude -> Hermes -> Cursor)", async () => {
    const dirClaude = freshDir("claude-hermes-src");
    const dirHermes = freshDir("hermes-mid");
    const dirCursor = freshDir("cursor-hermes-dst");

    applyChangesOrThrow(
      dirClaude,
      await claudeAdapter.write(PORTABLE_CANONICAL, { artifactRoot: dirClaude, scope: "project" }),
    );
    const canonical1 = await claudeAdapter.read({ artifactRoot: dirClaude, scope: "project" });
    expect(Object.keys(canonical1.skills ?? {})).toEqual(["review"]);

    applyChangesOrThrow(
      dirHermes,
      await hermesAdapter.write(canonical1, { artifactRoot: dirHermes, scope: "project" }),
    );
    expect(fs.existsSync(path.join(dirHermes, "skills", "general", "review", "SKILL.md"))).toBe(
      true,
    );

    const canonical2 = await hermesAdapter.read({ artifactRoot: dirHermes, scope: "project" });
    expect(Object.keys(canonical2.skills ?? {})).toEqual(["review"]);
    expect(canonical2.skills?.["general/review"]).toBeUndefined();
    expect(canonical2.skills?.review).toEqual(canonical1.skills?.review);

    applyChangesOrThrow(
      dirCursor,
      await cursorAdapter.write(canonical2, { artifactRoot: dirCursor, scope: "project" }),
    );
    const canonical3 = await cursorAdapter.read({ artifactRoot: dirCursor, scope: "project" });
    expect(Object.keys(canonical3.skills ?? {})).toEqual(["review"]);
    expect(canonical3.skills?.review).toEqual(canonical1.skills?.review);
    expect(canonical3.context?.global).toBe(canonical1.context?.global);
  });
});
