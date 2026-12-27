const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { lifecycleEvidence } = require("./matrix-lifecycle-evidence");
const file = path.resolve("output-lifecycle.test.ts");
const labels = {
  claude: [".claude/commands/team.v1.md", ".mcp.json / mcpServers / team.v1", ".claude/agents/team.v1.md", ".claude/rules/team.v1.md", ".claude/settings.json / hooks"],
  workbuddy: [".workbuddy/commands/team.v1.md", ".mcp.json / mcpServers / team.v1"],
};
function report() {
  return { success: true, testResults: [{ name: file, status: "passed", assertionResults:
    Object.entries(labels).flatMap(([adapter, paths]) => paths.map(label => ({ title: `${adapter} retains, retires and restores ${label}`, status: "passed" }))) }] };
}
test("requires all seven existing lifecycle fixtures and maps CLI aliases to adapter IDs", () => {
  assert.deepEqual([...lifecycleEvidence(report(), file)], ["claude-code", "workbuddy"]);
});
test("rejects missing, duplicate, skipped, failed and wrong-file lifecycle evidence", () => {
  for (const mutate of [r => r.testResults[0].assertionResults.pop(),
    r => r.testResults[0].assertionResults.push(r.testResults[0].assertionResults[0]),
    r => r.testResults[0].assertionResults[0].status = "skipped",
    r => r.testResults[0].assertionResults[0].status = "failed",
    r => r.testResults[0].name = path.resolve("wrong.test.ts"),
    r => r.success = false]) {
    const r = report(); mutate(r); assert.throws(() => lifecycleEvidence(r, file));
  }
});
test("reports the complete lifecycle file coverage without exposing test titles", () => {
  const r = report();
  r.testResults[0].assertionResults.push({ title: "future case", status: "passed" }, { title: "optional case", status: "skipped" });
  const lines = [];
  lifecycleEvidence(r, file, line => lines.push(line));
  assert.deepEqual(lines, ["[matrix lifecycle coverage] files=1 passed=8 skipped=1"]);
  r.testResults[0].assertionResults.push({ title: "unexpected failure", status: "failed" });
  assert.throws(() => lifecycleEvidence(r, file, line => lines.push(line)));
  assert.equal(lines.length, 1);
});
