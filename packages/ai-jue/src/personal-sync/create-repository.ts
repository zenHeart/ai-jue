import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import {
  packageManagerExecutable,
  packageManagerSpawnOptions,
} from "../package-manager";
import { readPackageManifest } from "../package-resolver";
import { ASSET_DIR, CONFIG_FILE } from "../paths";
import { git, stagePublication } from "./git";
import { capture, selectedPersonalSyncSource, type Target } from "./skills";
import { personalRepositoryConfig } from "./repository-config";
import type { BuiltinAdapterBootstrap } from "../builtin-adapter-bootstrap";

/** Prepare manifest data before any repository creation. */
export function preparePersonalRepositoryConfig(
  targets: readonly string[],
  baseDir: string,
  composition?: readonly BuiltinAdapterBootstrap[],
) {
  return personalRepositoryConfig(targets.map(target => {
    const { selection, packageName, packageDir } = selectedPersonalSyncSource(target, baseDir, "user", composition);
    // Read the manifest of the selected installation, never resolve the alias again.
    const manifest = readPackageManifest(path.join(packageDir, "package.json"));
    if (manifest.name !== packageName || typeof manifest.version !== "string" || !manifest.version)
      throw new Error("Missing selected Extension identity: " + packageName);
    return { selection, packageName, version: manifest.version };
  }));
}

/** Build and validate the initial asset commit locally before asking GitHub to create the private repository. */
export async function createRepository(
  slug: string,
  targets: Target[],
  from: string | undefined,
  names: string[],
  adapterRoot = __dirname,
  composition?: readonly BuiltinAdapterBootstrap[],
): Promise<string> {
  if (!/^[a-zA-Z0-9][\w-]*\/[a-zA-Z0-9][\w.-]*$/.test(slug))
    throw new Error("Expected GitHub OWNER/NAME.");
  if (!from && names.length)
    throw new Error("Select --from to collect skills.");
  if (from && !names.length) throw new Error("Select --skill NAME to collect.");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-new-repo-"));
  const write = (file: string, value: unknown) =>
    fs.writeFileSync(
      path.join(root, file),
      JSON.stringify(value, null, 2) + "\n",
    );
  try {
    const { dependencies, config } = preparePersonalRepositoryConfig(targets, adapterRoot, composition);
    write("package.json", {
      name: "personal-ai-assets",
      version: "1.0.0",
      private: true,
      dependencies,
    });
    fs.writeFileSync(path.join(root, CONFIG_FILE), "module.exports = " + JSON.stringify(config, null, 2) + ";\n");
    fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n/.ai-jue/\n");
    if (from) await capture(os.homedir(), from, names, root, false, adapterRoot, "user", composition);
    const install = spawnSync(
      packageManagerExecutable("npm"),
      [
        "install",
        "--package-lock-only",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
      ],
      { ...packageManagerSpawnOptions(root), timeout: 180_000 },
    );
    if (install.status !== 0)
      throw new Error("Could not lock the initial asset dependencies.");
    // Git 2.25 lacks init -b. Only set HEAD in this new, empty repository.
    git(root, "init");
    git(root, "symbolic-ref", "HEAD", "refs/heads/main");
    stagePublication(root, ".gitignore", CONFIG_FILE, "package.json", "package-lock.json", ...(from ? [ASSET_DIR] : []));
    git(root, "commit", "-m", "Initialize personal AI skills");
    execFileSync(
      "gh",
      [
        "repo",
        "create",
        slug,
        "--private",
        "--source",
        root,
        "--remote",
        "origin",
        "--push",
      ],
      {
        cwd: root,
        stdio: "inherit",
        timeout: 180_000,
        env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
      },
    );
    return "https://github.com/" + slug + ".git";
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
