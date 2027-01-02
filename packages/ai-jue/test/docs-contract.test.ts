import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import ts from "typescript";

function readRepoFile(...segments: string[]): string {
  return fs.readFileSync(path.join(process.cwd(), ...segments), "utf8");
}

function stripFencedCodeBlocks(content: string): string {
  const output: string[] = [];
  let fence: { character: string; length: number } | undefined;
  for (const line of content.split(/\r?\n/)) {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (!fence) {
      if (marker) {
        fence = { character: marker[1][0], length: marker[1].length };
        output.push("");
      } else {
        output.push(line);
      }
      continue;
    }
    const closing = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
    if (
      closing &&
      closing[1][0] === fence.character &&
      closing[1].length >= fence.length
    ) {
      fence = undefined;
    }
    output.push("");
  }
  return output.join("\n");
}

function markdownProse(content: string): string {
  return stripFencedCodeBlocks(content)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/`[^`\n]*`/g, "");
}

function expectLocalePair(directory: string, file: string): void {
  const chinese = markdownProse(readRepoFile("packages", "docs", directory, file));
  const english = markdownProse(readRepoFile("packages", "docs", "en", directory, file));
  expect(chinese).toMatch(/[\u3400-\u9fff]/);
  expect(english).not.toMatch(/[\u3400-\u9fff]/);
}

function listRfcDirectoryFiles(locale: "zh" | "en" = "zh"): string[] {
  const directory = locale === "en"
    ? path.join(process.cwd(), "packages", "docs", "en", "developer", "rfcs")
    : path.join(process.cwd(), "packages", "docs", "developer", "rfcs");
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "index.md")
    .map((entry) => entry.name)
    .sort();
}

function listRfcFiles(locale: "zh" | "en" = "zh"): string[] {
  return listRfcDirectoryFiles(locale).filter((file) => /^\d{4}-.+\.md$/.test(file));
}

function rfcSlug(file: string): string {
  return file.replace(/\.md$/, "");
}

function rfcIndexLinks(content: string, locale: "zh" | "en"): string[] {
  const base = locale === "en" ? "/en/developer/rfcs/" : "/developer/rfcs/";
  const links = [...markdownProse(content).matchAll(/\]\(([^)]+)\)/g)]
    .map((match) => match[1].split(/[?#]/)[0]);
  return links
    .map((link) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link)) return undefined;
      const pathname = link.startsWith("/")
        ? path.posix.normalize(link)
        : path.posix.normalize(path.posix.join(base, link));
      if (!pathname.startsWith(base)) return undefined;
      return pathname.slice(base.length).match(/^(\d{4}-.+\.md)$/)?.[1];
    })
    .filter((file): file is string => file !== undefined)
    .sort();
}

function sidebarLinksForVariable(content: string, variableName: string): Set<string> {
  const source = ts.createSourceFile(
    "config.mts",
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const links = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === variableName &&
      node.initializer
    ) {
      const collect = (child: ts.Node): void => {
        if (
          ts.isPropertyAssignment(child) &&
          ts.isIdentifier(child.name) &&
          child.name.text === "link" &&
          ts.isStringLiteral(child.initializer)
        ) {
          links.add(child.initializer.text);
        }
        ts.forEachChild(child, collect);
      };
      collect(node.initializer);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return links;
}

function objectProperty(
  object: ts.ObjectLiteralExpression,
  name: string,
): ts.PropertyAssignment | undefined {
  return object.properties.find((property): property is ts.PropertyAssignment =>
    ts.isPropertyAssignment(property) &&
    (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
    property.name.text === name,
  );
}

function defaultDefineConfigObject(source: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  let config: ts.ObjectLiteralExpression | undefined;
  for (const statement of source.statements) {
    if (!ts.isExportAssignment(statement) || statement.isExportEquals) continue;
    const findConfig = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "defineConfig" &&
        node.arguments[0] &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        config = node.arguments[0];
        return;
      }
      ts.forEachChild(node, findConfig);
    };
    findConfig(statement.expression);
  }
  return config;
}

function sidebarBindsVariable(
  content: string,
  localeKey: "root" | "en",
  route: string,
  variableName: string,
): boolean {
  const source = ts.createSourceFile(
    "config.mts",
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const config = defaultDefineConfigObject(source);
  if (!config) return false;
  const localesProperty = objectProperty(config, "locales");
  if (!localesProperty || !ts.isObjectLiteralExpression(localesProperty.initializer)) return false;
  const locale = objectProperty(localesProperty.initializer, localeKey);
  if (!locale || !ts.isObjectLiteralExpression(locale.initializer)) return false;
  const themeConfig = objectProperty(locale.initializer, "themeConfig");
  if (!themeConfig || !ts.isObjectLiteralExpression(themeConfig.initializer)) return false;
  const sidebar = objectProperty(themeConfig.initializer, "sidebar");
  if (!sidebar || !ts.isObjectLiteralExpression(sidebar.initializer)) return false;
  const binding = objectProperty(sidebar.initializer, route);
  return Boolean(
    binding &&
    ts.isIdentifier(binding.initializer) &&
    binding.initializer.text === variableName,
  );
}

describe("documentation contract", () => {
  it("keeps novice and CLI guides paired across locales", () => {
    for (const file of [
      "index.md",
      "what-is-ai-jue.md",
      "start-with-a-prompt.md",
      "discover-assets.md",
      "agent-quickstarts.md",
      "getting-started.md",
      "user-scope-and-reuse.md",
      "cross-device-sync.md",
      "presets.md",
      "migration.md",
      "configuration-guide.md",
      "daily-workflows.md",
      "creating-a-preset.md",
      "local-preset-development.md",
      "extensions.md",
      "integration.md",
    ]) {
      expectLocalePair("guide", file);
    }
  });

  it.each([
    ["README.md", "为什么叫 ai-jue (AI 诀)？", "为什么需要 ai-jue？", "典型场景",
      ["口诀", "秘诀", "诀窍"], ["配置碎片化", "经验碎片化"]],
    ["README.en.md", "Why the name ai-jue (AI 诀)?", "Why ai-jue?", "Common scenarios",
      ["Mnemonic", "Secret recipe", "Knack"], ["Fragmented configuration", "Fragmented experience"]],
  ] as const)("preserves the mission and connects reuse problems to verified workflows in %s", (file, name, why, scenarios, meanings, problems) => {
    const text = readRepoFile(file);
    const prose = markdownProse(text);
    const section = (title: string) => {
      const parts = prose.split("## " + title + "\n");
      expect(parts, title).toHaveLength(2);
      return parts[1].split(/^## /m)[0];
    };
    for (const word of meanings) expect(section(name)).toContain(word);
    for (const word of [...problems, "ESLint"]) expect(section(why)).toContain(word);
    const prefix = file === "README.md" ? "" : "en/";
    const guideRoot = `https://jue.zenheart.site/${prefix}guide/`;
    const guideUrl = (page: string) => `${guideRoot}${page}.html`;
    // Keep the route to each task in the example itself. Footer links alone do not exercise it.
    const examples = section(scenarios);
    for (const page of ["discover-assets", "getting-started", "migration", "user-scope-and-reuse", "presets", "local-preset-development", "cross-device-sync"]) {
      expect(examples, page).toContain(`](${guideUrl(page)})`);
      expect(readRepoFile("packages/docs", prefix, "guide", page + ".md")).toMatch(/^# /m);
    }
    expect(prose).toContain(`](${guideUrl("agent-quickstarts")})`);
    const guide = readRepoFile("packages/docs", prefix, "guide/getting-started.md");
    const commands = (source: string) => source.match(/^(?:npm install -D|npx jue apply --from claude --adapter codex).*$/gm);
    expect(commands(text)).toEqual(commands(guide));
    for (const evidence of [".claude/skills/review/references/check.md", ".agents/skills/review/references/check.md", "test marker v2"]) {
      expect(guide).toContain(evidence);
      expect(text).toContain(evidence);
    }
    expect(text).toContain("$review");

    const capabilities = file === "README.md"
      ? ["项目上下文", "规则", "命令", "技能", "子 Agent", "Hook", "MCP", "Preset", "Adapter", "Artifact"]
      : ["Project context", "Rules", "Commands", "Skills", "Subagents", "Hooks", "MCP", "Preset", "Adapter", "Artifact"];
    for (const capability of capabilities) expect(text, capability).toContain(capability);

    // Every scenario should lead to a real guide and an observable result.
    const table = examples.split(/^### /m)[0];
    const rows = table.split("\n").filter(line => /^\|/.test(line)).slice(2);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const [problem, request, evidence] = row.split("|").slice(1, -1).map(cell => cell.trim());
      expect(problem).toContain("](" + guideRoot);
      expect(request).toBeTruthy();
      expect(evidence).toBeTruthy();
    }
  });

  it("keeps the capability journey explicit in both start guides", () => {
    for (const locale of ["", "en"]) {
      const prefix = locale ? "en/" : "";
      const whatIs = readRepoFile("packages", "docs", prefix, "guide", "what-is-ai-jue.md");
      const start = readRepoFile("packages", "docs", prefix, "guide", "start-with-a-prompt.md");
      const whatTerms = locale
        ? ["Project context", "Rules", "Commands", "Skills", "Subagents", "Hooks", "MCP"]
        : ["项目上下文", "规则", "命令", "技能", "子 Agent", "Hook", "MCP"];
      const startTerms = locale
        ? ["Project context", "rules", "commands", "skills", "subagent", "Hook", "MCP"]
        : ["项目上下文", "规则", "命令", "技能", "子 Agent", "Hook", "MCP"];
      for (const term of whatTerms) expect(whatIs, term).toContain(term);
      for (const term of startTerms) {
        expect(start, term).toContain(term);
      }
    }
  });

  it("keeps the first-run promise capability-oriented", () => {
    const checks = [
      {
        prefix: "",
        basePreset: "基础预设",
        capabilityAsset: "能力资产",
        capabilityHeading: "新会话能找到需要的能力并读到来源文件吗？",
        entryHeading: "用一个入口复用各种能力",
      },
      {
        prefix: "en/",
        basePreset: "base preset",
        capabilityAsset: "capability asset",
        capabilityHeading: "Can a new session find the capability you need and read its source files?",
        entryHeading: "Reuse capabilities through one entry",
      },
    ];
    for (const check of checks) {
      const home = readRepoFile("packages", "docs", check.prefix, "index.md");
      const start = readRepoFile("packages", "docs", check.prefix, "guide", "start-with-a-prompt.md");
      expect(home).toContain(check.basePreset);
      expect(home).toContain(check.capabilityAsset);
      expect(home).toContain(check.capabilityHeading);
      expect(home).toMatch(/Hooks.*MCP/);
      expect(start).toContain(check.entryHeading);
    }
  });

  it("keeps active bilingual contracts on the shared roots and current commands", () => {
    const stale = /\bai\.config\.js\b|\.ai\/(?:skills|commands|rules)|ai-jue\.lock|--artifact-kind|\bjue (?:format|validate|extension validate|capability update)\b|\bextension validate\b|\$ai-jue\b|jue-(?:extract|sync-local|sync-remote)\b/;
    for (const locale of ["", "en"]) {
      for (const section of ["guide", "reference", "architecture", "agents", "specs", "ecosystem"]) {
        const dir = path.join("packages", "docs", locale, section);
        for (const file of fs.readdirSync(dir, { recursive: true, encoding: "utf8" })) {
          if (/\.(?:md|txt)$/.test(file)) expect(readRepoFile(dir, file), path.join(dir, file)).not.toMatch(stale);
        }
      }
      for (const dir of ["", "packages/ai-jue", "packages/jue-preset-base"])
        expect(readRepoFile(dir, locale ? "README.en.md" : "README.md")).not.toMatch(stale);
    }
    expect(fs.readdirSync("packages/jue-preset-base/skills")).toEqual(["jue"]);
  });

  it("keeps active docs on the current release and capability vocabulary", () => {
    const files = [
      "packages/ai-jue/README.md",
      "packages/ai-jue/README.en.md",
      "packages/jue-preset-base/README.md",
      "packages/jue-preset-base/README.en.md",
      "packages/ai-jue-adapter-codex/README.md",
      "packages/docs/architecture/asset-principles.md",
      "packages/docs/architecture/extensibility.md",
      "packages/docs/developer/implementation-status.md",
      "packages/docs/en/architecture/asset-principles.md",
      "packages/docs/en/architecture/extensibility.md",
      "packages/docs/en/developer/implementation-status.md",
      "packages/docs/ecosystem/presets.md",
      "packages/docs/en/ecosystem/presets.md",
      "packages/docs/reference/preset-manifest.md",
      "packages/docs/en/reference/preset-manifest.md",
    ];
    const stale = /资产语言选择|asset language options|language selection|install language|ai-jue@3\.1\.7|ai-jue-core@3\.1\.5|ai-jue-adapter-codex` 3\.1\.5|demo\.en\.md/;
    for (const file of files) expect(readRepoFile(file), file).not.toMatch(stale);
    const cliVersion = JSON.parse(readRepoFile("packages", "ai-jue", "package.json")).version;
    const coreVersion = JSON.parse(readRepoFile("packages", "ai-jue-core", "package.json")).version;
    for (const prefix of ["", "en"]) {
      const status = readRepoFile("packages", "docs", prefix, "developer", "implementation-status.md");
      expect(status).toContain(`ai-jue@${cliVersion}`);
      expect(status).toContain(`ai-jue-core@${coreVersion}`);
      // The minimum version for disabling MCP servers stays fixed across patch releases.
      const codex = readRepoFile("packages", "docs", prefix, "agents", "codex.md");
      expect(codex).toContain("ai-jue-adapter-codex` 3.2.0");
      expect(codex).toContain("enabled = false");
      for (const file of ["delivery-plan", "claude-code-execution"]) {
        const runbook = readRepoFile("packages", "docs", prefix, "developer", file + ".md");
        expect(runbook).toContain("smoke-personal-sync.js --native");
        expect(runbook).not.toMatch(/(?:专用|隔离)(?:测试)?账户|(?:dedicated|isolated) test account/i);
      }
    }
  });

  it("keeps asset journeys navigable and old bookmarks usable in both locales", () => {
    const sidebar = readRepoFile("packages", "docs", ".vitepress", "config.mts");
    for (const [lang, prefix] of [["zh", ""], ["en", "en/"]]) {
      const guides = sidebarLinksForVariable(sidebar, `${lang}GuideSidebar`);
      const developer = sidebarLinksForVariable(sidebar, `${lang}DeveloperSidebar`);
      const read = (file: string) => readRepoFile("packages", "docs", prefix, file);
      for (const slug of [
        "discover-assets", "getting-started", "migration", "presets",
        "configuration-guide", "user-scope-and-reuse", "cross-device-sync",
        "daily-workflows", "agent-quickstarts", "creating-a-preset",
        "local-preset-development", "what-is-ai-jue",
      ]) {
        expect(guides).toContain(`/${prefix}guide/${slug}`);
      }
      for (const slug of ["extensions", "integration"]) {
        expect(developer).toContain(`/${prefix}developer/${slug}`);
        expect(guides).not.toContain(`/${prefix}guide/${slug}`);
        expect(read(`guide/${slug}.md`)).toContain(`url=../developer/${slug}.html`);
      }
      expect(guides).toContain(`/${prefix}guide/start-with-a-prompt`);
      const start = read("guide/start-with-a-prompt.md");
      const version = JSON.parse(readRepoFile("packages", "jue-preset-base", "package.json")).version;
      expect(read("guide/setup.txt")).toContain(version);
      expect(start).toContain("jue-preset-base@" + version);
      for (const installer of ["install.sh", "install.ps1"]) {
        expect(start).toContain("https://jue.zenheart.site/" + installer);
        const script = readRepoFile("packages", "docs", "public", installer);
        expect(script).toContain("jue-preset-base@" + version);
        expect(script.replaceAll("\\", "/")).toContain("runtime/" + version);
      }
      const prompt = read("guide/setup.txt").trim();
      expect(start).toContain("@include: ./setup.txt");
      expect(start).toContain("](#terminal)");
      expect(start).toContain(`jue apply --base-skills --scope user --adapter codex --check`);
      for (const check of ["jue --version", "jue/SKILL.md", "references/", "--base-skills", "--check"]) {
        expect(prompt).toContain(check);
      }
      expect(prompt).toContain("jue inspect --assets");
      expect(prompt).toContain("https://jue.zenheart.site/install.sh");
      expect(prompt).toContain("https://jue.zenheart.site/install.ps1");
      const home = read("index.md");
      expect(home).toContain("@include: ./guide/setup.txt");
      expect(home).toContain("@include: ./guide/start-with-a-prompt.md#install");
      for (const entry of ["$jue", "/jue"]) {
        expect(home).toContain(entry);
        expect(start).toContain(entry);
      }
      expect(read("guide/index.md")).toContain("./discover-assets.md");
      expect(read("guide/discover-assets.md")).toContain("--scope user --skill review --dry-run");
      expect(read("guide/getting-started.md")).toContain(".agents/skills/review/references/check.md");
      expect(read("guide/presets.md")).toContain('presets: ["base", "team"]');
      const file = prefix ? "README.en.md" : "README.md";
      for (const dir of ["", "packages/ai-jue", "packages/jue-preset-base"]) {
        const content = readRepoFile(dir, file);
        expect(content).toContain(prompt);
        expect(content).toContain("start-with-a-prompt");
        expect(content).toContain(`/${prefix}guide/presets.html`);
      }
    }
  });

  it("connects team setup to native output and capability limits", () => {
    for (const locale of ["", "en"]) {
      const read = (page: string) => readRepoFile("packages/docs", locale, page + ".md");
      expect(read("guide/index")).toContain("./creating-a-preset.md");
      expect(read("guide/creating-a-preset")).toContain("./local-preset-development.md");
      const reuse = readRepoFile("packages/jue-preset-base/skills/jue/references", "reuse.md");
      for (const token of ["AGENTS.md", "rules/", "commands/", "skills/", "agents/", "hooks/", "mcp.json",
        "apply --adapter claude --adapter codex --dry-run", "apply --skill review --adapter codex --dry-run"])
        expect(reuse).toContain(token);
      const comparison = read("guide/local-preset-development");
      for (const token of ["degraded", "AGENTS.md", "jue-command-handoff", "verifier.toml",
        "SessionStart", "handbook", "--adapter claude --adapter codex --check"])
        expect(comparison).toContain(token);
      const outputs = read("agents/index");
      for (const target of ["Claude Code", "Codex", "Antigravity", "WorkBuddy", "OpenClaw", "Hermes"])
        expect(outputs).toContain("| " + target);
      for (const token of ["--skip-unsupported", "skills/list", "agy --add-dir . agents",
        "openclaw skills list --json", "openclaw hooks list --json", "disabled: true"])
        expect(outputs).toContain(token);
    }
  });

  it("links the shipped presets and adapter packages from both ecosystem catalogs", () => {
    const config = readRepoFile("packages", "docs", ".vitepress", "config.mts");
    const packages = fs.readdirSync("packages").filter((name) => name.startsWith("ai-jue-adapter-"));
    const skills = fs.readdirSync("packages/jue-preset-base/skills");
    for (const page of ["presets", "plugins"]) {
      expectLocalePair("ecosystem", page + ".md");
      for (const [lang, prefix] of [["zh", ""], ["en", "en/"]]) {
        const path = "/" + prefix + "ecosystem/";
        const sidebar = lang + "EcosystemSidebar";
        expect(sidebarBindsVariable(config, prefix ? "en" : "root", path, sidebar)).toBe(true);
        expect(sidebarLinksForVariable(config, sidebar)).toContain(path + page);
        expect(readRepoFile("packages", "docs", prefix, "index.md")).toContain(path + page + ".html");
        const catalog = readRepoFile("packages", "docs", prefix, "ecosystem", page + ".md");
        for (const name of page === "plugins" ? packages : ["jue-preset-base", ...skills]) {
          expect(catalog).toContain("`" + name + "`");
        }
      }
    }
  });

  it("points both orphan removal records to the current authorization rules", () => {
    for (const locale of ["", "en"]) {
      const dir = ["packages", "docs", locale, "developer", "rfcs"];
      const file = "0005-directory-per-item-prune.md";
      const index = readRepoFile(...dir, "index.md");
      const row = index.split("\n").find(line => line.includes(file));
      expect(row).toContain("| Superseded |");
      const record = readRepoFile(...dir, file).split("\n## ")[0];
      expect(record).toContain("Superseded");
      expect(record).toContain("(0010-shared-assets-and-runtime.md)");

      const collision = readRepoFile(...dir, "0006-skill-same-runtime-collision.md");
      const contract = collision.split(/^## (?:详细合同|Contract)$/m)[1]?.split(/^## /m)[0];
      expect(contract).toContain("(0010-shared-assets-and-runtime.md)");
      expect(contract).not.toContain("RFC-0005");
    }
  });

  it("keeps public specifications and references paired across locales", () => {
    for (const file of [
      "jue-mvp.md",
      "canonical-model.md",
      "capability-source.md",
      "codex-claude-code-adapters.md",
    ]) {
      expectLocalePair("specs", file);
    }

    for (const file of [
      "index.md",
      "project-config.md",
      "preset-manifest.md",
      "extension-api.md",
      "glossary.md",
    ]) {
      expectLocalePair("reference", file);
    }

    for (const file of [
      "index.md",
      "workflow.md",
      "capability.md",
      "preset.md",
      "extension.md",
    ]) {
      expectLocalePair(path.join("reference", "cli"), file);
    }
  });

  it("keeps Agent support profiles paired and uses one maturity model", () => {
    for (const file of [
      "index.md",
      "claude-code.md",
      "codex.md",
      "grok.md",
      "openclaw.md",
      "hermes.md",
    ]) {
      expectLocalePair("agents", file);
      const content = readRepoFile("packages", "docs", "agents", file);
      for (const level of ["Read", "Write", "Artifact", "Confirm"]) {
        expect(content).toContain(level);
      }
    }
  });

  it("freezes the closed six-concept architecture", () => {
    const architecture = readRepoFile(
      "packages",
      "docs",
      "architecture",
      "index.md",
    );
    const glossary = readRepoFile(
      "packages",
      "docs",
      "reference",
      "glossary.md",
    );
    const combined = `${architecture}\n${glossary}`;

    for (const concept of [
      "Capability",
      "Preset",
      "Canonical DSL",
      "Extension",
      "Adapter",
      "Artifact",
    ]) {
      expect(combined).toContain(concept);
    }

    for (const forbidden of [
      "Canonical Capability Graph",
      "Native Remainder",
      "Adapter Contract",
      "Transformation Plan",
      "Artifact Driver",
      "Capability Converter",
    ]) {
      expect(combined).not.toContain(forbidden);
    }
  });

  it("keeps the core CLI to init, apply, and inspect", () => {
    const cli = readRepoFile(
      "packages",
      "docs",
      "reference",
      "cli",
      "index.md",
    );
    const workflow = readRepoFile(
      "packages",
      "docs",
      "reference",
      "cli",
      "workflow.md",
    );
    const status = readRepoFile(
      "packages",
      "docs",
      "developer",
      "implementation-status.md",
    );

    for (const command of ["jue init", "jue apply", "jue inspect"]) {
      expect(cli).toContain(command);
      expect(status).toContain(command);
    }
    for (const option of ["--dry-run", "--check", "--diagnostics"]) {
      expect(`${cli}\n${workflow}`).toContain(option);
    }
    for (const command of ["jue plan", "jue verify", "jue doctor"]) {
      expect(`${cli}\n${workflow}`).not.toContain(command);
    }
  });

  it("reuses npm for Extensions without a Jue package manifest", () => {
    const api = readRepoFile(
      "packages",
      "docs",
      "reference",
      "extension-api.md",
    );
    const sidebar = readRepoFile(
      "packages",
      "docs",
      ".vitepress",
      "config.mts",
    );

    expect(api).toContain("peerDependencies");
    expect(api).toContain("exports");
    expect(api).toContain("defineExtension");
    expect(api).not.toContain("package.json#jue");
    expect(sidebar).not.toContain("extension-manifest");
  });

  it("freezes one Adapter runtime contract and host-owned scope defaults", () => {
    const chineseApi = readRepoFile(
      "packages",
      "docs",
      "reference",
      "extension-api.md",
    );
    const englishApi = readRepoFile(
      "packages",
      "docs",
      "en",
      "reference",
      "extension-api.md",
    );
    const chineseContract = readRepoFile(
      "packages",
      "docs",
      "developer",
      "documentation-contract.md",
    );
    const englishContract = readRepoFile(
      "packages",
      "docs",
      "en",
      "developer",
      "documentation-contract.md",
    );
    const governance = readRepoFile("packages", "jue-preset-internal", "AGENTS.md");

    expect(chineseApi).toContain("默认导出是 Extension 唯一运行时入口");
    expect(chineseApi).toContain("supportedScopes");
    expect(chineseApi).toContain("缺省为 `[\"project\"]`");
    expect(englishApi).toContain("default export is the Extension's only runtime entry");
    expect(englishApi).toContain("supportedScopes");
    expect(englishApi).toContain("defaults to `[\"project\"]`");
    expect(chineseContract).toContain("变化放大门禁");
    expect(englishContract).toContain("Change-amplification gate");
    expect(governance).toContain("Define shared defaults once in Core");
    expect(chineseContract).toContain("首选");
    expect(chineseContract).toContain("次选");
    expect(chineseContract).toContain("末选");
    expect(englishContract).toContain("Preferred");
    expect(englishContract).toContain("Secondary");
    expect(englishContract).toContain("Last choice");
    expect(readRepoFile("packages", "docs", "guide", "creating-a-preset.md")).toContain("首选");
    expect(readRepoFile("packages", "docs", "en", "guide", "creating-a-preset.md")).toContain(
      "Preferred",
    );
  });

  it("keeps RFC directories symmetric and canonically named", () => {
    expect(listRfcDirectoryFiles("en")).toEqual(listRfcDirectoryFiles("zh"));
    for (const locale of ["zh", "en"] as const) {
      expect(listRfcDirectoryFiles(locale), `${locale} RFC filenames`).toEqual(listRfcFiles(locale));
    }
  });

  it("keeps Developer pages paired across locales", () => {
    for (const file of [
      "index.md",
      "documentation-contract.md",
      "implementation-status.md",
      "roadmap.md",
      "delivery-plan.md",
      "claude-code-execution.md",
      path.join("rfcs", "index.md"),
      ...listRfcFiles().map((file) => path.join("rfcs", file)),
    ]) {
      expectLocalePair("developer", file);
    }
  });

  it("keeps tool installation proposed and separate from the accepted Hermes scheduling decision", () => {
    for (const locale of ["", "en"]) {
      const dir = ["packages", "docs", locale, "developer", "rfcs"];
      const index = readRepoFile(...dir, "index.md").split("\n");
      const file = "0017-skill-executables.md";
      expect(index.find(line => line.includes(file))).toContain("| Proposed |");
      expect(index.find(line => line.includes("0007-hermes-cron-capability.md"))).toContain("| Accepted |");
      const proposal = readRepoFile(...dir, file);
      expect(proposal.split("\n## ")[0]).toContain("Proposed");
      for (const link of ["issues/42", "pull/43", "0008-extension-owned-capability-registry.md", "0010-shared-assets-and-runtime.md"]) {
        expect(proposal).toContain(link + ")");
      }
    }
  });

  it("lists exactly the RFC files present in both locale indexes", () => {
    const chineseIndex = readRepoFile("packages", "docs", "developer", "rfcs", "index.md");
    const englishIndex = readRepoFile("packages", "docs", "en", "developer", "rfcs", "index.md");
    for (const [index, label] of [[chineseIndex, "zh"], [englishIndex, "en"]] as const) {
      expect(rfcIndexLinks(index, label), `${label} RFC index`).toEqual(listRfcFiles(label));
    }
  });

  it("strips long fenced code blocks without removing surrounding prose", () => {
    const backticks = "Before\n````md\n```\n中文\n```\n````\nAfter";
    const tildes = "Before\n~~~~md\n中文\n~~~~\nAfter";
    for (const content of [backticks, tildes]) {
      const prose = markdownProse(content);
      expect(prose).toContain("Before");
      expect(prose).toContain("After");
      expect(prose).not.toContain("中文");
    }
  });

  it("reads sidebar bindings only from the default defineConfig", () => {
    const config = `export default withMermaid(defineConfig({
      locales: {
        root: { themeConfig: { sidebar: { "/developer/": zhDeveloperSidebar } } },
        en: { themeConfig: { sidebar: { "/en/developer/": enDeveloperSidebar } } },
      },
    }));`;
    expect(sidebarBindsVariable(config, "root", "/developer/", "zhDeveloperSidebar")).toBe(true);
    expect(sidebarBindsVariable(config, "en", "/en/developer/", "enDeveloperSidebar")).toBe(true);
    expect(sidebarBindsVariable(
      `const decoy = defineConfig({ locales: { root: { themeConfig: { sidebar: { "/developer/": [] } } } } });\n${config}`,
      "root",
      "/developer/",
      "zhDeveloperSidebar",
    )).toBe(true);
    expect(sidebarBindsVariable(
      `${config}\nconst decoy = defineConfig({ locales: { root: { themeConfig: { sidebar: { "/developer/": [] } } } } });`,
      "root",
      "/developer/",
      "zhDeveloperSidebar",
    )).toBe(true);
    expect(sidebarBindsVariable(
      `${config.replace('"/developer/": zhDeveloperSidebar', '"/developer/": []')}\nconst decoy = { locales: { root: { themeConfig: { sidebar: { "/developer/": zhDeveloperSidebar } } } } };`,
      "root",
      "/developer/",
      "zhDeveloperSidebar",
    )).toBe(false);
  });

  it("registers every RFC page in both VitePress sidebars", () => {
    const sidebar = readRepoFile(
      "packages",
      "docs",
      ".vitepress",
      "config.mts",
    );
    expect(sidebarBindsVariable(sidebar, "root", "/developer/", "zhDeveloperSidebar")).toBe(true);
    expect(sidebarBindsVariable(sidebar, "en", "/en/developer/", "enDeveloperSidebar")).toBe(true);
    const chineseLinks = [...sidebarLinksForVariable(sidebar, "zhDeveloperSidebar")]
      .filter((link) => link.startsWith("/developer/rfcs/"))
      .sort();
    const englishLinks = [...sidebarLinksForVariable(sidebar, "enDeveloperSidebar")]
      .filter((link) => link.startsWith("/en/developer/rfcs/"))
      .sort();
    expect(chineseLinks).toEqual([
      "/developer/rfcs/",
      ...listRfcFiles().map((file) => `/developer/rfcs/${rfcSlug(file)}`),
    ].sort());
    expect(englishLinks).toEqual([
      "/en/developer/rfcs/",
      ...listRfcFiles("en").map((file) => `/en/developer/rfcs/${rfcSlug(file)}`),
    ].sort());
  });

  it("keeps Markdown code fences renderable", () => {
    const docsRoot = path.join(process.cwd(), "packages", "docs");
    const markdownFiles: string[] = [];
    const collect = (directory: string): void => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.name === "dist" && directory.endsWith(".vitepress")) continue;
        const target = path.join(directory, entry.name);
        if (entry.isDirectory()) collect(target);
        else if (target.endsWith(".md")) markdownFiles.push(target);
      }
    };
    collect(docsRoot);

    for (const file of markdownFiles) {
      const content = fs.readFileSync(file, "utf8");
      const fences = content.split("\n").filter((line) => /^\s*```/.test(line));
      expect(fences.length, file).toBe(2 * Math.floor(fences.length / 2));
    }
  });
});
