// Run only on the disposable project created by smoke-apply.js.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { once } = require("node:events");
const { verify } = require("./verify-personal-skill");

async function main() {
  const cwd = process.cwd();
  const home = path.join(cwd, "home");
  if (process.platform === "win32" || process.env.HOME !== home) {
    throw Error("Use the isolated macOS or Linux bootstrap fixture.");
  }
  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });
  const root = path.join(cwd, ".agents/skills");
  const expected = fs.readdirSync(root);
  const selected = ["jue", "adapter-creator", "jue-command-repo-governance"];
  // Capture only evidence of injection. Reject the request before any model executes.
  const instructions = fs.readFileSync("AGENTS.md", "utf8").replace(/\r\n/g, "\n");
  const rules = instructions.split(/^## Rule: /m).slice(1);
  if (!rules.length) throw Error("Missing governance rules");
  const markers = [
    ...rules.map(rule => rule.split("<!-- AI-JUE:END -->")[0].trim()),
    ...selected.map(name => fs.readFileSync(path.join(root, name, "SKILL.md"), "utf8")
      .replace(/\r\n/g, "\n").split(/^---$/m).slice(2).join("---").trim()),
  ];
  if (markers.some(text => !text)) throw Error("Missing governance content");
  let observed = 0;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    if (req.url === "/v1/responses") {
      const body = Buffer.concat(chunks).toString();
      observed = markers.filter(marker => body.includes(JSON.stringify(marker).slice(1, -1))).length;
    }
    res.writeHead(400, { "content-type": "application/json" });
    res.end('{"error":{"message":"end of local bootstrap probe"}}');
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${server.address().port}/v1`;
    const options = [
      'model_provider="fixture"', 'model_providers.fixture.name="Fixture"',
      `model_providers.fixture.base_url="${url}"`, 'model_providers.fixture.wire_api="responses"',
      "model_providers.fixture.requires_openai_auth=false", 'cli_auth_credentials_store="file"',
      "analytics.enabled=false", "feedback.enabled=false",
    ];
    const input = [{ type: "text", text: selected.map(name => "$" + name).join(" ") }];
    await verify("codex", ["app-server", ...options.flatMap(x => ["-c", x])], {
      id: 1, method: "initialize", params: { clientInfo: { name: "jue-bootstrap", version: "1" } },
    }, (msg, send) => {
      if (msg.error) throw Error("Codex RPC failed at request " + msg.id);
      if (msg.id === 1) {
        send({ method: "initialized" });
        send({ id: 2, method: "skills/list", params: { cwds: [cwd], forceReload: true } });
      }
      if (msg.id === 2) {
        const skills = msg.result.data.flatMap(d => d.skills);
        for (const name of expected) {
          const file = fs.realpathSync(path.join(root, name, "SKILL.md"));
          const skill = skills.find(s => s.name === name && s.enabled && fs.realpathSync(s.path) === file);
          if (!skill) throw Error("Missing native project skill: " + name);
          if (selected.includes(name)) input.push({ type: "skill", name, path: skill.path });
        }
        console.log("Codex project skills verified by path:", expected.length);
        send({ id: 3, method: "thread/start", params: {
          cwd, modelProvider: "fixture", model: "gpt-5.4", ephemeral: true,
          approvalPolicy: "never", sandbox: "read-only",
        } });
      }
      if (msg.id === 3) {
        send({ id: 4, method: "turn/start", params: { threadId: msg.result.thread.id, input } });
      }
      return msg.method === "turn/completed";
    }, 35000);
    if (observed !== markers.length) throw Error(`Codex injected ${observed}/${markers.length} markers`);
    console.log("Local request verified for all project rules and all three selected skills. No model executed.");
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
