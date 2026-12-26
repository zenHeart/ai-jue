const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { contractEvidence, evidenceTable, equalityTitles, equalityPattern } = require("./matrix-evidence");

const target = { id: "neutral", artifact: "project", file: path.resolve("contract.test.ts") };
const titles = [
  "normalize(read(write(C))) = normalize(C) for a synthetic Canonical fixture",
  'normalize(read(write(read(N)))) = normalize(read(N)) for the "project" native fixture',
];
function report() {
  return { success: true, testResults: [{ name: target.file, status: "passed",
    assertionResults: titles.map(title => ({ title, status: "passed", ancestorTitles: ["neutral adapter contract"] })) }] };
}

test("requires both exact equality contracts for the correct file and adapter", () => {
  assert.deepEqual([...contractEvidence(report(), [target])], ["neutral"]);
  const wrong = report();
  wrong.testResults[0].name = path.resolve("other.test.ts");
  assert.throws(() => contractEvidence(wrong, [target]));
  const wrongAdapter = report();
  wrongAdapter.testResults[0].assertionResults[0].ancestorTitles = ["other adapter contract"];
  assert.throws(() => contractEvidence(wrongAdapter, [target]));
});

test("rejects failed, skipped, missing and duplicate evidence", () => {
  for (const status of ["failed", "pending", "skipped", "todo"]) {
    const value = report();
    value.testResults[0].assertionResults[1].status = status;
    assert.throws(() => contractEvidence(value, [target]));
  }
  const failure = report(); failure.success = false;
  assert.throws(() => contractEvidence(failure, [target]));
  const missing = report(); missing.testResults[0].assertionResults.pop();
  assert.throws(() => contractEvidence(missing, [target]));
  const duplicate = report(); duplicate.testResults[0].assertionResults.push(duplicate.testResults[0].assertionResults[0]);
  assert.throws(() => contractEvidence(duplicate, [target]));
});

test("only fresh contract results change read and round-trip columns in both locales", () => {
  const rows = [{ id: "neutral", artifact: "project", cells: [{ status: "context", paths: ["AGENTS.md"] }] }];
  const verified = contractEvidence(report(), [target]);
  assert.match(evidenceTable(rows, true, ["context"], {}, verified), /\| Fixture verified \| Observed: Instructions \| Fixture verified \| Unverified \| Unverified \| Unverified \|/);
  assert.match(evidenceTable(rows, false, ["context"], {}, verified), /\| 样本已验证 \| 已观察: 指令 \| 样本已验证 \| 未验证 \| 未验证 \| 未验证 \|/);
  assert.match(evidenceTable(rows, true, ["context"], {}), /\| Unverified \| Observed: Instructions \| Unverified \|/);
});

test('selects the exact equality titles including regex punctuation, not other operations', () => {
  const targets = [{ artifact: 'project' }, { artifact: 'workspace' }, { artifact: 'a+b.[x]$' }];
  const pattern = new RegExp(equalityPattern(targets));
  for (const { artifact } of targets) {
    for (const title of equalityTitles(artifact)) {
      assert.ok(pattern.test('neutral adapter contract > ' + title), title);
    }
  }
  for (const title of [...equalityTitles('plugin').slice(1), 'passes native confirmation for the "project" Artifact kind',
    'a second write() with the same synthetic Canonical produces zero changes (idempotent)',
    equalityTitles('project')[0] + ' extra', equalityTitles('a+b.[x]$')[1].replace('a+b.[x]$', 'ab.x')]) {
    assert.equal(pattern.test('neutral adapter contract > ' + title), false, title);
  }
});

test("renders lifecycle fixtures without implying equality or native consumption", () => {
  const rows = [{ id: "workbuddy", artifact: "project", cells: [{ status: "context", paths: ["AGENTS.md"] }] }];
  const lifecycle = new Set(["workbuddy"]);
  assert.match(evidenceTable(rows, true, ["context"], {}, new Set(), lifecycle), /\| Unverified \| Observed: Instructions \| Unverified \| Fixture verified \| Fixture verified \| Unverified \|/);
  assert.match(evidenceTable(rows, false, ["context"], {}, new Set(), lifecycle), /\| 未验证 \| 已观察: 指令 \| 未验证 \| 样本已验证 \| 样本已验证 \| 未验证 \|/);
});
