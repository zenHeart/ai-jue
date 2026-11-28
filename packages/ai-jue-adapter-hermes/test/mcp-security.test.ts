import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChangesOrThrow, type CanonicalDocument } from "ai-jue-core";
import { write } from "../src/write";

describe("hermes MCP write-side credential interception", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function tempRoot(suffix: string): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `jue-hermes-mcp-sec-${suffix}-`));
    roots.push(root);
    return root;
  }

  it("rejects literal env credentials before writing config.yaml", async () => {
    const root = tempRoot("env");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          leaked: {
            command: "node",
            args: ["server.js"],
            env: { API_KEY: "sk-live-hermes-secret" },
          },
        },
      },
    };

    await expect(write(canonical, { artifactRoot: root, scope: "project" })).rejects.toThrow(
      "must reference a runtime environment variable",
    );
    expect(fs.existsSync(path.join(root, "config.yaml"))).toBe(false);
  });

  it("rejects literal header credentials and preserves existing config.yaml", async () => {
    const root = tempRoot("headers");
    const configPath = path.join(root, "config.yaml");
    const original = "model:\n  provider: default\n";
    fs.writeFileSync(configPath, original);

    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          remote: {
            command: "node",
            headers: { Authorization: "Bearer sk-live-hermes-header" },
          },
        },
      },
    };

    await expect(write(canonical, { artifactRoot: root, scope: "project" })).rejects.toThrow(
      "header Authorization contains a literal credential",
    );
    expect(fs.readFileSync(configPath, "utf8")).toBe(original);
  });

  it("rejects literal args credentials before writing config.yaml", async () => {
    const root = tempRoot("args");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          remote: {
            command: "node",
            args: ["--api-key", "sk-live-hermes-arg"],
          },
        },
      },
    };

    await expect(write(canonical, { artifactRoot: root, scope: "project" })).rejects.toThrow(
      "args[1] contains a literal credential",
    );
    expect(fs.existsSync(path.join(root, "config.yaml"))).toBe(false);
  });

  it("allows placeholder references in env and headers", async () => {
    const root = tempRoot("safe");
    const canonical: CanonicalDocument = {
      mcp: {
        servers: {
          safe: {
            command: "node",
            args: ["server.js", "--token=${API_TOKEN}"],
            env: { API_KEY: "${API_KEY}" },
            headers: { Authorization: "Bearer ${API_TOKEN}" },
          },
        },
      },
    };

    const changes = await write(canonical, { artifactRoot: root, scope: "project" });
    applyChangesOrThrow(root, changes);

    const written = fs.readFileSync(path.join(root, "config.yaml"), "utf8");
    expect(written).toContain("${API_KEY}");
    expect(written).toContain("Bearer ${API_TOKEN}");
  });
});
