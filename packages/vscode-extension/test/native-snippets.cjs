const assert = require("node:assert/strict");
const execute = require("node:util").promisify(require("node:child_process").execFile);
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const vscode = require("vscode");

const cli = path.join(path.dirname(require.resolve("ai-jue/package.json")), "dist/cli.js");
const run = (...args) => vscode.commands.executeCommand(...args);
const insert = (name) => run("editor.action.insertSnippet", { name, langId: "javascript" });
async function waitForText(doc, text, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (doc.getText().includes(text)) return;
    await delay(25);
  }
  assert.fail(`Timed out waiting for snippet text: ${text}`);
}

async function exercise(target, type, folder) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "blank-"));
  fs.mkdirSync(path.join(cwd, ".git"));
  fs.writeFileSync(path.join(cwd, "package.json"), JSON.stringify({ type }));
  const config = path.join(cwd, "jue.config.js");
  fs.writeFileSync(config, "");
  const doc = await vscode.workspace.openTextDocument(config);
  const editor = await vscode.window.showTextDocument(doc);
  await run("workbench.action.focusActiveEditorGroup");
  await insert("jue.config.js Template");
  if (target === "claude") {
    // VS Code sends selection updates separately from command completion.
    for (const [from, to] of [["module.exports =", "export default"], ["codex", "claude"]]) {
      for (let i = 0; i < 100 && doc.getText(editor.selection) !== from; i++) await delay(50);
      assert.equal(doc.getText(editor.selection), from);
      await run("type", { text: to });
      await run("jumpToNextSnippetPlaceholder");
    }
  }
  await run("leaveSnippet");
  await waitForText(doc, "ai-jue-adapter-" + target);
  assert.ok(doc.getText().includes("ai-jue-adapter-" + target));
  assert.ok(doc.getText().includes(target + ": { enabled: true }"));
  if (target === "claude") {
    const index = doc.getText().indexOf("  skills:");
    assert.ok(index > 0);
    const pos = doc.positionAt(index);
    editor.selection = new vscode.Selection(pos, pos);
    await insert("MCP Server Config");
    await run("leaveSnippet");
  }
  assert.ok(await doc.save());
  const apply = (...args) => execute("node", [cli, "apply", ...args], { cwd, timeout: 8000 });
  await assert.rejects(apply("--check"), { code: 3 });
  await apply();
  await apply("--check");
  const skill = path.join(cwd, folder, "skills/jue-sample/SKILL.md");
  assert.match(fs.readFileSync(skill, "utf8"), /jue-sample-v1/);
  const mcp = path.join(cwd, ".mcp.json");
  if (target === "claude") {
    assert.deepEqual(JSON.parse(fs.readFileSync(mcp, "utf8")).mcpServers, {
      "jue-handbook": { type: "http", url: "https://handbook.example.invalid/mcp" },
    });
  } else assert.ok(!fs.existsSync(mcp));
}

exports.run = async () => {
  await exercise("codex", "commonjs", ".agents");
  await exercise("claude", "module", ".claude");
};
