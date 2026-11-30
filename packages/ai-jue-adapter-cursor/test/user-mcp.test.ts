import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { applyChangesOrThrow } from "ai-jue-core";
import { read } from "../src/read";
import { write } from "../src/write";

describe("Cursor user-scope MCP", () => {
  it("writes ~/.cursor/mcp.json while preserving existing servers", async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-user-mcp-"));
    const cursor = path.join(home, ".cursor");
    fs.mkdirSync(cursor, { recursive: true });
    fs.writeFileSync(
      path.join(cursor, "mcp.json"),
      JSON.stringify({ mcpServers: { existing: { command: "node", args: ["existing.js"] } }, other: true }),
    );

    const changes = await write(
      { mcp: { servers: { docs: { url: "${env:DOCS_MCP_URL}", headers: { Authorization: "${env:DOCS_TOKEN}" }, scope: "user" } } } },
      { artifactRoot: home, scope: "user", artifactKind: "project" },
    );
    expect(changes).toHaveLength(1);
    expect(changes[0].path).toBe(".cursor/mcp.json");
    expect(changes[0].scope).toBe("user");

    applyChangesOrThrow(home, changes);
    const parsed = JSON.parse(fs.readFileSync(path.join(cursor, "mcp.json"), "utf8"));
    expect(parsed.other).toBe(true);
    expect(parsed.mcpServers.docs.url).toBe("${env:DOCS_MCP_URL}");
    expect((await read({ artifactRoot: home, scope: "user" })).mcp?.servers.docs).toEqual({
      url: "${env:DOCS_MCP_URL}",
      headers: { Authorization: "${env:DOCS_TOKEN}" },
    });
  });

  it("rejects non-MCP capabilities in user scope", async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-cursor-user-scope-"));
    await expect(
      write(
        { skills: { review: { content: "Review changes." } } },
        { artifactRoot: home, scope: "user", artifactKind: "project" },
      ),
    ).rejects.toThrow("Cursor user scope currently supports MCP only");
  });
});
