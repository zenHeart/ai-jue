const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fileEvidence, evidenceTable } = require("./matrix-evidence");

test("requires observed output for supported capabilities and instructions", () => {
  assert.throws(() => fileEvidence({ status: "supported", paths: [] }));
  assert.throws(() => fileEvidence({ status: "context", paths: [] }));
  assert.equal(fileEvidence({ status: "supported", paths: ["skill.md"] }), "observed");
});

test("distinguishes degradation, omission and rejected unsupported writes", () => {
  assert.equal(fileEvidence({ status: "degraded", paths: ["skill.md"] }), "observed");
  assert.equal(fileEvidence({ status: "degraded", paths: [] }), "omitted");
  assert.equal(fileEvidence({ status: "unsupported", paths: [] }), "notApplicable");
  assert.throws(() => fileEvidence({ status: "unsupported", paths: ["unexpected.md"] }));
  assert.throws(() => fileEvidence({ status: "unknown", paths: [] }));
});

test("renders file observations separately from untested operations in both locales", () => {
  const rows = [{ id: "neutral", artifact: "project", cells: [
    { status: "context", paths: ["AGENTS.md"] },
    { status: "unsupported", paths: [] },
    { status: "degraded", paths: [] },
  ] }];
  const columns = ["context", "rules", "commands"];
  const en = evidenceTable(rows, true, columns, {});
  const zh = evidenceTable(rows, false, columns, {});
  assert.match(en, /\| neutral \| project \| Unverified \| Observed: Instructions<br>Omitted: Commands<br>Not applicable: Rules \| Unverified \| Unverified \| Unverified \| Unverified \|/);
  assert.match(zh, /\| neutral \| project \| 未验证 \| 已观察: 指令<br>省略: 命令<br>不适用: 规则 \| 未验证 \| 未验证 \| 未验证 \| 未验证 \|/);
  assert.throws(() => evidenceTable(rows, true, ["context"], {}));
});
