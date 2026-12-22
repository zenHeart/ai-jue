import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import {
  packageManagerExecutable,
  packageManagerSpawnOptions,
} from "../package-manager";
import { resolvePackageEntry } from "../package-resolver";
import { ASSET_DIR, CONFIG_FILE } from "../paths";
import { git, stagePublication } from "./git";
import { capture, type Target } from "./skills";

/** Build and validate the initial asset commit locally before asking GitHub to create the private repository. */
export async function createRepository(
  slug: string,
  targets: Target[],
  from: Target | undefined,
  names: string[],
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
    const dependencies: Record<string, string> = {};
    for (const target of targets) {
      const name = "ai-jue-adapter-" + target;
      dependencies[name] = String(
        resolvePackageEntry(name, [__dirname]).manifest.version,
      );
    }
    write("package.json", {
      name: "personal-ai-assets",
      version: "1.0.0",
      private: true,
      dependencies,
    });
    const config = {
      extensions: targets.map((target) => "ai-jue-adapter-" + target),
      targets: Object.fromEntries(
        targets.map((target) => [
          target,
          { artifact: "project", scope: "user" },
        ]),
      ),
    };
    fs.writeFileSync(path.join(root, CONFIG_FILE), "module.exports = " + JSON.stringify(config, null, 2) + ";\n");
    fs.writeFileSync(path.join(root, ".gitignore"), "node_modules/\n/.ai-jue/\n");
    if (from) await capture(os.homedir(), from, names, root, false);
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
