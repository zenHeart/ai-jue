const assert = require("node:assert/strict");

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

function evidenceTable(rows, en, columns, names) {
  const labels = en ? {
    context: "Instructions", rules: "Rules", commands: "Commands", skills: "Skills", agents: "Agents", hooks: "Hooks", mcp: "MCP",
    observed: "Observed", omitted: "Omitted", notApplicable: "Not applicable", unknown: "Unverified",
  } : {
    context: "指令", rules: "规则", commands: "命令", skills: "技能", agents: "子 Agent", hooks: "Hook", mcp: "MCP",
    observed: "已观察", omitted: "省略", notApplicable: "不适用", unknown: "未验证",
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
    // No inference from declared support or file markers to other operations.
    return row([names[id] || id, artifact, labels.unknown, write, ...Array(4).fill(labels.unknown)]);
  });
  return [row(header), row(Array(header.length).fill("---")), ...body].join("\n");
}

module.exports = { fileEvidence, evidenceTable };
