const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { assertExtensionDefinition, CANONICAL_CAPABILITY_TYPES } = require("ai-jue-core");
const { adapterPackages } = require("./adapter-bootstrap-composition.json");
const handoff = require("./handoff-fixture");
const { evidenceTable } = require("./matrix-evidence");

const packages = path.resolve(__dirname, "../packages");
const docs = path.join(packages, "docs");
const read = file => fs.readFileSync(file, "utf8");
const names = { "claude-code": "Claude Code", codex: "Codex", antigravity: "Antigravity / Agy",
  openclaw: "OpenClaw", hermes: "Hermes", workbuddy: "WorkBuddy" };
const markers = {
  context: "Use the team checklist", rules: "Include the check command", commands: "Summarize the change",
  skills: "team marker", agents: "Report missing results", hooks: "node --version", mcp: "handbook.example.invalid",
};
const columns = ["context", ...CANONICAL_CAPABILITY_TYPES];
assert.deepEqual(Object.keys(markers).sort(), [...columns].sort());

function contract(home, pkg, adapter) {
  const { id, capabilities, metadata } = adapter;
  const cwd = fs.mkdtempSync(path.join(home, "project-"));
  const config = { extensions: [path.join(packages, pkg)], presets: ["team"] };
  fs.writeFileSync(path.join(cwd, "jue.config.js"), "module.exports=" + JSON.stringify(config));
  const command = [path.join(packages, "ai-jue/dist/cli.js"), "apply", "--adapter", id, "--scope", "project"];
  function run(flags, code = 0) {
    const result = spawnSync(process.execPath, [...command, ...flags], { cwd, encoding: "utf8", timeout: 20000,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home,
        AI_JUE_DISABLE_AUTO_INSTALL: "1", AI_JUE_LANG: "en" } });
    assert.equal(result.status, code, id + " " + (result.error || result.stdout + result.stderr));
  }
  if (Object.values(capabilities).includes("unsupported")) {
    run([], 2);
    assert.deepEqual(fs.readdirSync(cwd), ["jue.config.js"]);
    command.push("--skip-unsupported");
  }
  run(["--dry-run"]);
  assert.deepEqual(fs.readdirSync(cwd), ["jue.config.js"]);
  run([]);
  run(["--check"]);
  const files = fs.readdirSync(cwd, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => path.relative(cwd, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .filter(file => !file.startsWith(".ai-jue/") && file !== "jue.config.js").sort();
  const cells = columns.map(key => {
    const status = key === "context" ? "context" : capabilities[key];
    const paths = files.filter(file => read(path.join(cwd, file)).includes(markers[key]));
    assert.ok(["context", "supported", "degraded", "unsupported"].includes(status), id + "/" + key);
    if (status !== "degraded") assert.equal(paths.length > 0, status !== "unsupported", id + "/" + key);
    return { status, paths };
  });
  return { id, artifact: metadata.defaultArtifact, cells };
}

function table(rows, en) {
  const labels = en ? { supported: "Supported", degraded: "Degraded", unsupported: "Unsupported", context: "" }
    : { supported: "支持", degraded: "降级", unsupported: "不支持", context: "" };
  const header = en ? ["Instructions", "Rules", "Commands", "Skills", "Agents", "Hooks", "MCP"]
    : ["指令", "规则", "命令", "技能", "子 Agent", "Hook", "MCP"];
  const row = values => "| " + values.join(" | ") + " |";
  return [row(["Agent", "Artifact", ...header]), row(Array(columns.length + 2).fill("---")),
    ...rows.map(({ id, artifact, cells }) => row([names[id] || id, artifact,
      ...cells.map(({ status, paths }) => [labels[status], ...paths.map(p => "`" + p + "`"),
        status === "degraded" && !paths.length && (en ? "omitted" : "省略")].filter(Boolean).join("<br>"))]))].join("\n");
}

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-matrix-")));
try {
  handoff(read(path.join(docs, "guide/creating-a-preset.md")), path.join(home, "node_modules/jue-preset-team"));
  const rows = adapterPackages.flatMap(pkg => {
    const extension = require(pkg).default;
    assertExtensionDefinition(extension);
    return extension.adapters.map(adapter => contract(home, pkg, adapter));
  });
  assert.ok(rows.length && new Set(rows.map(row => row.id)).size === rows.length);
  for (const locale of ["", "en"]) {
    const file = path.join(docs, locale, "agents/index.md");
    const source = read(file);
    const region = /<!-- adapter-matrix:start -->[\s\S]*?<!-- adapter-matrix:end -->/g;
    assert.equal(source.match(region)?.length, 1, file);
    const updated = source.replace(region, () => "<!-- adapter-matrix:start -->\n" + table(rows, locale) + "\n<!-- adapter-matrix:end -->");
    const evidenceRegion = /<!-- adapter-evidence:start -->[\s\S]*?<!-- adapter-evidence:end -->/g;
    assert.equal(source.match(evidenceRegion)?.length, 1, file);
    const complete = updated.replace(evidenceRegion, () => "<!-- adapter-evidence:start -->\n" +
      evidenceTable(rows, Boolean(locale), columns, names) + "\n<!-- adapter-evidence:end -->");
    if (process.argv.includes("--write")) fs.writeFileSync(file, complete);
    else assert.ok(source === complete, "Run npm run generate:matrix for " + file);
  }
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
