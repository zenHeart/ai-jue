const assert = require("node:assert/strict");
const path = require("node:path");

// These titles come from defineOutputLifecycleSuite's existing CLI fixtures.
// A passing combined fixture proves both operations, not native consumption.
const fixtures = [
  { id: "claude-code", alias: "claude", labels: [".claude/commands/team.v1.md",
    ".mcp.json / mcpServers / team.v1", ".claude/agents/team.v1.md",
    ".claude/rules/team.v1.md", ".claude/settings.json / hooks"] },
  { id: "workbuddy", alias: "workbuddy", labels: [".workbuddy/commands/team.v1.md",
    ".mcp.json / mcpServers / team.v1"] },
];

function lifecycleEvidence(report, file, reportCoverage = () => {}) {
  assert.equal(report.success, true, "Lifecycle contract run failed");
  const suites = report.testResults.filter(result => path.resolve(result.name) === path.resolve(file));
  assert.equal(suites.length, 1, "Expected one lifecycle contract file");
  assert.equal(suites[0].status, "passed");
  const verified = new Set();
  for (const { id, alias, labels } of fixtures) {
    for (const label of labels) {
      const title = `${alias} retains, retires and restores ${label}`;
      const matches = suites[0].assertionResults.filter(result => result.title === title);
      assert.equal(matches.length, 1, title);
      assert.equal(matches[0].status, "passed", title);
    }
    verified.add(id);
  }
  // This full-file run can replace the duplicate top-level CI execution.
  const results = suites[0].assertionResults;
  const passed = results.filter(result => result.status === "passed").length;
  const skipped = results.filter(result => ["skipped", "pending", "todo"].includes(result.status)).length;
  assert.equal(passed + skipped, results.length, "Unexpected lifecycle test outcome");
  reportCoverage(`[matrix lifecycle coverage] files=1 passed=${passed} skipped=${skipped}`);
  return verified;
}

module.exports = { lifecycleEvidence };
