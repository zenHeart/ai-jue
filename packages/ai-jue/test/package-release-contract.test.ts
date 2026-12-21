import { execFileSync } from "node:child_process";
import fs from "fs";
import path from "path";
import semver from "semver";
import { describe, expect, it } from "vitest";

interface PackageManifest {
  name: string;
  version: string;
  private?: boolean;
  main?: string;
  types?: string;
  bin?: Record<string, string>;
  exports?: Record<string, unknown>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

const PUBLISHED_DIRS = [
  "ai-jue",
  "ai-jue-core",
  "ai-jue-adapter-claude",
  "ai-jue-adapter-codex",
  "ai-jue-adapter-hermes",
  "ai-jue-adapter-openclaw",
  "ai-jue-adapter-antigravity",
  "ai-jue-adapter-workbuddy",
] as const;

function manifest(directory: string): PackageManifest {
  const file = path.join(process.cwd(), "packages", directory, "package.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as PackageManifest;
}

const { normalizeExecOutput } = require(
  path.join(process.cwd(), ".github", "scripts", "publish-batch.js"),
) as { normalizeExecOutput(output: string | null): string };

describe("published package release contract", () => {
  const manifests = PUBLISHED_DIRS.map(manifest);
  const byName = new Map(manifests.map((item) => [item.name, item]));

  it("accepts inherited stdio's null result after a successful publish", () => {
    expect(normalizeExecOutput(" 2.0.0\n")).toBe("2.0.0");
    expect(normalizeExecOutput(null)).toBe("");
  });

  it("uses bounded internal ranges that include the in-repo release", () => {
    for (const consumer of manifests) {
      const ranges = {
        ...consumer.dependencies,
        ...consumer.devDependencies,
        ...consumer.peerDependencies,
      };
      for (const [dependency, range] of Object.entries(ranges)) {
        const local = byName.get(dependency);
        if (!local) continue;
        expect(range, `${consumer.name} -> ${dependency}`).not.toBe("*");
        expect(
          semver.satisfies(local.version, range),
          `${consumer.name} requires ${dependency}@${range}, local release is ${local.version}`,
        ).toBe(true);
      }
    }
  });

  it("keeps workspace versions and internal dependencies in sync with the lockfile", () => {
    const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8")).packages;
    for (const directory of [...PUBLISHED_DIRS, "jue-preset-base", "vscode-extension"]) {
      const item = manifest(directory);
      const key = `packages/${directory}`;
      expect(lock[`node_modules/${item.name}`], item.name).toMatchObject({ link: true, resolved: key });
      expect(lock[key]?.version, item.name).toBe(item.version);
      for (const field of ["dependencies", "peerDependencies", "devDependencies"] as const) {
        expect(lock[key]?.[field], `${item.name} ${field}`).toEqual(item[field]);
      }
    }
  });

  it("ships runtime fixes before their preset and pins the editor to local builds", () => {
    const batch = JSON.parse(execFileSync(process.execPath, [".github/scripts/parse-release-note.js"],
      { encoding: "utf8" })) as { name: string; version: string }[];
    const names = batch.map(item => item.name);
    const base = manifest("jue-preset-base");
    const editor = manifest("vscode-extension");
    expect(editor.private).toBe(true);
    expect(names).not.toContain(editor.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of ["ai-jue", "ai-jue-adapter-claude", "ai-jue-adapter-codex"]) {
      const version = byName.get(name)!.version;
      expect(editor.dependencies?.[name], name).toBe(version);
      const range = base.dependencies?.[name] ?? "";
      expect(semver.satisfies(version, range), name).toBe(true);
      if (names.includes(base.name) && names.includes(name)) {
        expect(names.indexOf(name), name).toBeLessThan(names.indexOf(base.name));
        expect(semver.minVersion(range)?.version, name).toBe(version);
      }
    }
  });

  it("publishes one explicit root entry for every Extension", () => {
    const coreRange = `^${byName.get("ai-jue-core")!.version}`;
    for (const directory of PUBLISHED_DIRS.filter((name) => name.startsWith("ai-jue-adapter-"))) {
      const item = manifest(directory);
      expect(Object.keys(item.exports ?? {}), item.name).toEqual(["."]);
      expect(item.peerDependencies?.["ai-jue-core"], item.name).toBe(coreRange);
      expect(item.devDependencies?.["ai-jue-core"], item.name).toBe(coreRange);
      expect(item.dependencies?.["ai-jue-core"], item.name).toBeUndefined();
      for (const [dependency, range] of Object.entries(item.peerDependencies ?? {})) {
        if (!byName.has(dependency)) continue;
        expect(item.devDependencies?.[dependency], `${item.name} -> ${dependency}`).toBe(range);
      }
    }
  });

  it("points every package export at a built file", () => {
    for (const directory of PUBLISHED_DIRS.filter((name) => name !== "ai-jue")) {
      const item = manifest(directory);
      for (const [subpath, target] of Object.entries(item.exports ?? {})) {
        expect(typeof target, `${item.name} export ${subpath}`).toBe("object");
        for (const [condition, relativePath] of Object.entries(target as Record<string, unknown>)) {
          expect(typeof relativePath, `${item.name} export ${subpath}.${condition}`).toBe("string");
          expect(
            fs.existsSync(path.join(process.cwd(), "packages", directory, String(relativePath))),
            `${item.name} export ${subpath}.${condition} -> ${relativePath}`,
          ).toBe(true);
        }
      }
    }
  });

  it("publishes ai-jue as a CLI-only package with real bin entries", () => {
    const cli = manifest("ai-jue");
    expect(cli.main).toBeUndefined();
    expect(cli.types).toBeUndefined();
    expect(cli.exports).toBeUndefined();
    expect(cli.bin).toEqual({
      jue: "dist/cli.js",
    });
    for (const entry of Object.values(cli.bin ?? {})) {
      expect(fs.existsSync(path.join(process.cwd(), "packages", "ai-jue", entry))).toBe(true);
    }
  });

  it("keeps the CLI runtime free of Adapter packages", () => {
    const cli = manifest("ai-jue");
    expect(Object.keys({
      ...cli.dependencies,
      ...cli.optionalDependencies,
    }).filter((name) => name.startsWith("ai-jue-adapter-"))).toEqual([]);
  });

  it("ships the Codex TOML parser as a runtime dependency", () => {
    const codex = manifest("ai-jue-adapter-codex");
    expect(codex.dependencies?.["@iarna/toml"]).toBe("^2.2.5");
  });
});

const { waitForRegistry } = require(
  path.join(process.cwd(), ".github", "scripts", "wait-for-registry.js"),
);
const items = [{ name: "alpha", version: "1.1.0" }];
const visible = () => Response.json({
  versions: { "1.1.0": { dist: { tarball: "https://registry.npmjs.org/alpha/-/alpha-1.1.0.tgz" } } },
});

it("waits for the exact install metadata and the corresponding tarball", async () => {
  const replies = [
    new Response(null, { status: 404 }),
    Response.json({ versions: { "1.0.0": {} } }),
    visible(), new Response(null, { status: 404 }),
    visible(), new Response(null, { status: 200 }),
  ];
  await waitForRegistry(items, async (url: string, options: RequestInit) => {
    if (options.method === "HEAD") {
      expect(url).toBe("https://registry.npmjs.org/alpha/-/alpha-1.1.0.tgz");
    } else {
      expect(url).toBe("https://registry.npmjs.org/alpha");
      expect(new Headers(options.headers).get("accept")).toContain("install-v1");
    }
    return replies.shift();
  }, 4, 0);
  expect(replies).toHaveLength(0);
});

it("fails closed on timeouts, malformed plans and registry errors", async () => {
  const stale = async () => Response.json({ versions: { "1.0.0": {} } });
  const forbidden = async () => new Response(null, { status: 403 });
  await expect(waitForRegistry(items, stale, 1, 0)).rejects.toThrow(/alpha@1\.1\.0/);
  await expect(waitForRegistry(items, forbidden, 1, 0)).rejects.toThrow(/403/);
  await expect(waitForRegistry([], visible)).rejects.toThrow(/empty/);
});

it("keeps waiting for delayed batch members without polling ready archives again", async () => {
  const batch = [...items, { name: "beta", version: "1.0.0" }];
  const seen: string[] = [];
  await expect(waitForRegistry(batch, async (url: string, options: RequestInit) => {
    seen.push(url);
    if (url.endsWith("/beta")) return new Response(null, { status: 404 });
    return options.method === "HEAD" ? new Response() : visible();
  }, 2, 0)).rejects.toThrow("Unavailable on npm: beta@1.0.0");
  expect(seen.filter(url => url.endsWith("/beta"))).toHaveLength(2);
  expect(seen.filter(url => url.endsWith(".tgz"))).toHaveLength(1);
});

it("rejects unexpected archive origins before requesting them", async () => {
  const foreign = async () => Response.json({
    versions: { "1.1.0": { dist: { tarball: "https://example.org/archive.tgz" } } },
  });
  await expect(waitForRegistry(items, foreign, 1, 0)).rejects.toThrow("Unexpected tarball origin");
});

it("checks the release batch on npm before uploading the Pages site", () => {
  const file = path.join(process.cwd(), ".github/workflows/pages.yml");
  const { jobs } = require("js-yaml").load(fs.readFileSync(file, "utf8"));
  const steps: { run?: string; uses?: string }[] = jobs.build.steps;
  const upload = steps.findIndex(step => step.uses?.startsWith("actions/upload-pages-artifact@"));
  expect(upload).toBeGreaterThan(0);
  const gate = steps.slice(0, upload).find(step => step.run?.includes("wait-for-registry.js"));
  expect(gate?.run).toContain("node .github/scripts/parse-release-note.js release-note.md");
  expect(gate?.run).toContain('RELEASE_ITEMS="$items" node .github/scripts/wait-for-registry.js');
  expect(gate).not.toHaveProperty("continue-on-error", true);
});
