const assert = require("node:assert/strict");
const path = require("node:path");

// Preserve strict legacy evidence unless the Adapter explicitly declines projection.
function instructionStatus(metadata) {
  const value = metadata.writesProjectInstructions;
  assert.ok(value === undefined || typeof value === "boolean");
  return value === false ? "unsupported" : "context";
}

// Only call this with paths observed after a successful apply/check contract.
function fileEvidence({ status, paths }) {
  assert.ok(Array.isArray(paths));
  if (status === "unsupported") {
    assert.equal(paths.length, 0);
    return "notApplicable";
  }
  if (status === "degraded" && !paths.length) return "omitted";
  assert.ok(["supported", "degraded", "context"].includes(status));
  assert.ok(paths.length, "Expected matching output");
  return "observed";
}

// Exact, operation-specific equality assertions, not aggregate test counts.
function equalityTitles(artifact) {
  return [
    "normalize(read(write(C))) = normalize(C) for a synthetic Canonical fixture",
    `normalize(read(write(read(N)))) = normalize(read(N)) for the "${artifact}" native fixture`,
  ];
}

function equalityPattern(targets) {
  const escapePattern = value => value.replace(/[.*+?^$\{\}()|[\]\\]/g, character => "\\" + character);
  const titles = [...new Set(targets.flatMap(({ artifact }) => equalityTitles(artifact)))];
  return "(?:" + titles.map(escapePattern).join("|") + ")$";
}

function contractEvidence(report, targets) {
  assert.equal(report.success, true, "Contract run failed");
  assert.ok(Array.isArray(report.testResults));
  const verified = new Set();
  for (const { id, artifact, file } of targets) {
    assert.ok(!verified.has(id), "Duplicate adapter evidence target: " + id);
    const suites = report.testResults.filter(result => path.resolve(result.name) === path.resolve(file));
    assert.equal(suites.length, 1, "Expected one contract file for " + id);
    assert.equal(suites[0].status, "passed", id);
    for (const title of equalityTitles(artifact)) {
      const matches = suites[0].assertionResults.filter(result => result.title === title &&
        result.ancestorTitles.includes(id + " adapter contract"));
      assert.equal(matches.length, 1, id + ": " + title);
      assert.equal(matches[0].status, "passed", id + ": " + title);
    }
    verified.add(id);
  }
  return verified;
}

function evidenceTable(rows, en, columns, names, verified = new Set(), lifecycle = new Set()) {
  const labels = en ? {
    context: "Instructions", rules: "Rules", commands: "Commands", skills: "Skills", agents: "Agents", hooks: "Hooks", mcp: "MCP",
    observed: "Observed", omitted: "Omitted", notApplicable: "Not applicable", unknown: "Unverified", fixture: "Fixture verified",
  } : {
    context: "指令", rules: "规则", commands: "命令", skills: "技能", agents: "子 Agent", hooks: "Hook", mcp: "MCP",
    observed: "已观察", omitted: "省略", notApplicable: "不适用", unknown: "未验证", fixture: "样本已验证",
  };
  const header = en ? ["Agent", "Artifact", "Read", "Write (file)", "Round trip", "Retire", "Restore", "Native consumption"]
    : ["Agent", "Artifact", "读取", "写入（文件）", "往返", "退役", "恢复", "原生消费"];
  const row = values => "| " + values.join(" | ") + " |";
  const body = rows.map(({ id, artifact, cells }) => {
    assert.equal(cells.length, columns.length);
    const groups = { observed: [], omitted: [], notApplicable: [] };
    cells.forEach((cell, i) => {
      assert.ok(Object.hasOwn(labels, columns[i]));
      groups[fileEvidence(cell)].push(labels[columns[i]]);
    });
    const write = Object.entries(groups).filter(([, values]) => values.length)
      .map(([state, values]) => labels[state] + ": " + values.join(", ")).join("<br>");
    // Read participates in both equality contracts; this is not exhaustive coverage.
    const equality = verified.has(id) ? labels.fixture : labels.unknown;
    const outputLifecycle = lifecycle.has(id) ? labels.fixture : labels.unknown;
    return row([names[id] || id, artifact, equality, write, equality, outputLifecycle, outputLifecycle, labels.unknown]);
  });
  return [row(header), row(Array(header.length).fill("---")), ...body].join("\n");
}

module.exports = { instructionStatus, fileEvidence, equalityTitles, equalityPattern, contractEvidence, evidenceTable };
