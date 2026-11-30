import fs from "fs";
import os from "os";
import path from "path";
import { parse as parseToml } from "@iarna/toml";
import { describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

function tempRoot(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Codex MCP scope mapping", () => {
  it("writes project MCP servers into TOML and preserves unrelated config", async () => {
    const root = tempRoot("jue-codex-project-mcp-");
    fs.mkdirSync(path.join(root, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".codex", "config.toml"),
      [
        'model = "gpt-5"',
        "",
        "[mcp_servers.existing]",
        'url = "https://example.test/existing"',
        "",
        "[sandbox]",
        'mode = "workspace-write"',
        "",
      ].join("\n"),
    );

    const changes = await write(
      {
        mcp: {
          servers: {
            docs: { url: "https://example.test/docs", scope: "project" },
          },
        },
      },
      { artifactRoot: root, scope: "project", artifactKind: "project" },
    );

    expect(changes).toHaveLength(1);
    expect(changes[0].path).toBe(".codex/config.toml");
    expect(changes[0].scope).toBe("project");
    applyChangesOrThrow(root, changes);

    const parsed = parseToml(
      fs.readFileSync(path.join(root, ".codex", "config.toml"), "utf8"),
    ) as any;
    expect(parsed.model).toBe("gpt-5");
    expect(parsed.sandbox.mode).toBe("workspace-write");
    expect(parsed.mcp_servers.existing.url).toBe("https://example.test/existing");
    expect(parsed.mcp_servers.docs.url).toBe("https://example.test/docs");
  });

  it("maps user-scope MCP through the user Codex config root", async () => {
    const root = tempRoot("jue-codex-user-mcp-");
    const changes = await write(
      {
        mcp: {
          servers: {
            docs: { url: "https://example.test/docs", scope: "user" },
          },
        },
      },
      { artifactRoot: root, scope: "user", artifactKind: "project" },
    );

    expect(changes[0].scope).toBe("user");
    applyChangesOrThrow(root, changes);
    const canonical = await read({ artifactRoot: root, scope: "user" });
    expect(canonical.mcp?.servers.docs).toEqual({ url: "https://example.test/docs" });
  });

  it("rejects a server whose declared scope differs from apply scope", async () => {
    const root = tempRoot("jue-codex-scope-mismatch-");
    await expect(
      write(
        { mcp: { servers: { docs: { url: "https://example.test/docs", scope: "user" } } } },
        { artifactRoot: root, scope: "project", artifactKind: "project" },
      ),
    ).rejects.toThrow('scope "user" does not match apply scope "project"');
  });

  it("rejects non-MCP capabilities in user scope", async () => {
    const root = tempRoot("jue-codex-user-scope-");
    await expect(
      write(
        { skills: { review: { content: "Review changes." } } },
        { artifactRoot: root, scope: "user", artifactKind: "project" },
      ),
    ).rejects.toThrow("Codex user scope currently supports MCP only");
  });
});
