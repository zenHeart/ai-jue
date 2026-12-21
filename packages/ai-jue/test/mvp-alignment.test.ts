import fs from "fs";
import path from "path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { handler as applyHandler } from "../src/commands/apply";
import { initI18n } from "../src/i18n";
import { createTempProject } from "./helpers/temp-project";

const originalCwd = process.cwd();
const roots: string[] = [];

beforeAll(async () => {
  await initI18n("en");
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = 0;
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(label: string): string {
  const root = createTempProject(label);
  roots.push(root);
  return root;
}

function write(root: string, relativePath: string, content: string): void {
  const filePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function applyArgs(overrides: Record<string, unknown> = {}): any {
  return {
    adapter: [],
    all: false,
    "dry-run": false,
    check: false,
    frozen: false,
    watch: false,
    ...overrides,
  };
}

describe("MVP alignment apply flows", () => {
  it("loads assets from --config while writing into the current project", async () => {
    const assetRepo = tempRoot("jue-asset-repo-");
    const project = tempRoot("jue-target-project-");
    write(assetRepo, "jue.config.js", `module.exports = {
      extensions: ["ai-jue-adapter-codex"],
      targets: { codex: { artifact: "project" } },
    };\n`);
    write(assetRepo, ".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: Demo\n---\nDemo body\n");
    write(assetRepo, ".agents/skills/demo/references/guide.md", "Asset repo reference\n");
    process.chdir(project);

    await applyHandler(applyArgs({
      adapter: ["codex"],
      config: path.join(assetRepo, "jue.config.js"),
    }), { userHome: path.join(project, "home") });

    expect(process.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, ".agents/skills/demo/SKILL.md"))).toBe(true);
    expect(fs.readFileSync(path.join(project, ".agents/skills/demo/references/guide.md"), "utf8"))
      .toBe("Asset repo reference\n");
    expect(fs.readFileSync(path.join(assetRepo, ".agents/skills/demo/SKILL.md"), "utf8")).toBe("---\nname: demo\ndescription: Demo\n---\nDemo body\n");
  });

  it("skips unsupported rules with --skip-unsupported and still writes skills", async () => {
    const project = tempRoot("jue-skip-unsupported-");
    write(project, "jue.config.js", `module.exports = {
      extensions: ["ai-jue-adapter-hermes"],
      targets: { hermes: { artifact: "workspace" } },
      rules: { style: { content: "Project rule" } },
      skills: { demo: { content: "Demo body" } },
    };\n`);
    process.chdir(project);

    await applyHandler(applyArgs({
      adapter: ["hermes"],
      "skip-unsupported": true,
    }), { userHome: path.join(project, "home") });

    expect(process.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, "skills/general/demo/SKILL.md"))).toBe(true);
  });

  it("honors targets.<adapter>.onUnsupported=skip without the CLI flag", async () => {
    const project = tempRoot("jue-target-skip-");
    write(project, "jue.config.js", `module.exports = {
      extensions: ["ai-jue-adapter-hermes"],
      targets: { hermes: { artifact: "workspace", onUnsupported: "skip" } },
      rules: { style: { content: "Project rule" } },
      skills: { demo: { content: "Demo body" } },
    };\n`);
    process.chdir(project);

    await applyHandler(applyArgs({ adapter: ["hermes"] }), {
      userHome: path.join(project, "home"),
    });

    expect(process.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, "skills/general/demo/SKILL.md"))).toBe(true);
  });
});
