import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { confirm } from "../src/confirm";

const cli = vi.hoisted(() => vi.fn());
vi.mock("child_process", () => ({ execFileSync: cli }));

const plugin = {
  id: "handoff", name: "handoff", version: "4.5.6", enabled: true, status: "loaded",
  format: "bundle", bundleFormat: "codex",
};
const other = { ...plugin, id: "review", name: "review" };

async function run(list: unknown, details: unknown) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-bundle-"));
  try {
    fs.mkdirSync(path.join(root, ".codex-plugin"));
    fs.writeFileSync(path.join(root, ".codex-plugin/plugin.json"), JSON.stringify({
      name: plugin.name, version: plugin.version,
    }));
    cli.mockReset().mockReturnValueOnce("Options: --pin")
      .mockReturnValueOnce("Installed")
      .mockReturnValueOnce(typeof list === "string" ? list : JSON.stringify(list))
      .mockReturnValueOnce(JSON.stringify({ plugin: details }));
    return await confirm([], { scope: "project", artifactRoot: root, artifactKind: "compatible-bundle" });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

it("inspects the matching inventory ID even when a different bundle comes first", async () => {
  const entry = { ...plugin, id: "handoff-installed" };
  const result = await run({ plugins: [other, entry] }, entry);
  expect(result.status).toBe("confirmed");
  expect(cli.mock.calls[3][1].slice(2)).toEqual(["plugins", "inspect", entry.id, "--json"]);
});

it.each([
  ["older installed version", { version: "4.5.5" }],
  ["missing declared version", { version: undefined }],
  ["disabled plugin", { enabled: false }],
  ["failed load", { status: "error" }],
  ["native format", { format: "native" }],
  ["other bundle type", { bundleFormat: "claude" }],
  ["another plugin", other],
  ["missing load status", { status: undefined }],
] as const)("rejects %s in either record", async (_reason, changed) => {
  const mismatch = { ...plugin, ...changed };
  for (const [listed, details] of [[mismatch, plugin], [plugin, mismatch]]) {
    const result = await run({ plugins: [other, listed] }, details);
    expect(result.status).toBe("failed");
    expect(cli).toHaveBeenCalledTimes(listed === plugin ? 4 : 3);
  }
});

it("requires a unique loaded entry and the same ID in the details", async () => {
  const alias = { ...plugin, id: "another-id" };
  expect((await run([plugin, alias], plugin)).status).toBe("failed");
  expect(cli).toHaveBeenCalledTimes(3);
  expect((await run([plugin], alias)).status).toBe("failed");
  expect(cli).toHaveBeenCalledTimes(4);
});

it("keeps unrelated metadata out of the inventory", async () => {
  const result = await run({ plugins: [other], diagnostics: [plugin] }, plugin);
  expect(result.status).toBe("failed");
  expect(cli).toHaveBeenCalledTimes(3);
});

it("keeps raw CLI output out of confirmation errors", async () => {
  const result = await run("diagnostic marker", plugin);
  expect(result.status).toBe("failed");
  expect(result.evidence).not.toContain("diagnostic marker");
});
