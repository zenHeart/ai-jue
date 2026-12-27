const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Accept only the named, declarative files in the walkthrough.
module.exports = function handoff(example, source) {
  const paths = ["package.json", "AGENTS.md", "rules/evidence.md", "commands/handoff.md",
    "skills/review/SKILL.md", "skills/review/references/team.md", "agents/verifier.md",
    "hooks/SessionStart/index.json", "mcp.json"];
  const blocks = [...example.matchAll(/^\*\*`([^`]+)`\*\*\r?\n\r?\n```(?:md|json)\r?\n([\s\S]*?)^```/gm)];
  assert.deepEqual(blocks.map(match => match[1]), paths);
  for (const [, name, text] of blocks) {
    const file = path.join(source, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return paths;
};
