// Native inventory probe for the isolated homes created by smoke-personal-sync.
// No model request, provider token, or user project is needed.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const home = process.env.HOME;
const cwd = process.cwd();
async function verify(agent, args, initial, inspect) {
  const child = spawn(agent, args, {
    cwd,
    stdio: ["pipe", "pipe", "ignore"],
    env: {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      SystemRoot: process.env.SystemRoot,
      CODEX_HOME: path.join(home, ".codex"),
      CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    },
  });
  const send = (obj) => child.stdin.write(JSON.stringify(obj) + "\n");
  child.stdin.on("error", () => {});
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(agent + " inventory timed out")),
        20000,
      );
      child.once("error", reject);
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(agent + " exited " + code));
      });
      readline.createInterface({ input: child.stdout }).on("line", (line) => {
        try {
          if (inspect(JSON.parse(line), send)) {
            clearTimeout(timer);
            resolve();
          }
        } catch (error) {
          clearTimeout(timer);
          reject(error);
        }
      });
      send(initial);
    });
  } finally {
    child.kill();
  }
}
async function main() {
  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });
  await verify(
    "codex",
    ["app-server"],
    {
      id: 1,
      method: "initialize",
      params: { clientInfo: { name: "jue-smoke", version: "1.0" } },
    },
    (msg, send) => {
      if (msg.id === 1) {
        send({ method: "initialized" });
        send({
          id: 2,
          method: "skills/list",
          params: { cwds: [cwd], forceReload: true },
        });
      }
      if (msg.id !== 2) return false;
      const skill = msg.result?.data
        ?.flatMap((d) => d.skills)
        .find((s) => s.name === "review" && s.enabled !== false);
      if (
        !skill ||
        fs.realpathSync(skill.path) !==
          fs.realpathSync(path.join(home, ".agents/skills/review/SKILL.md"))
      )
        throw Error("Codex did not discover the installed user skill");
      if (
        fs.readFileSync(
          path.join(path.dirname(skill.path), "references/check.md"),
          "utf8",
        ) !== "test marker"
      )
        throw Error("Missing reference");
      return true;
    },
  );
  console.log(
    "Codex app-server discovered the user skill and resolved its reference path.",
  );
  await verify(
    "claude",
    [
      "-p",
      "--strict-mcp-config",
      "--mcp-config",
      '{"mcpServers":{}}',
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--setting-sources",
      "user",
    ],
    {
      type: "control_request",
      request_id: "jue-probe",
      request: { subtype: "initialize" },
    },
    (msg) => {
      if (
        msg.type !== "control_response" ||
        msg.response?.request_id !== "jue-probe"
      )
        return false;
      if (
        !msg.response?.response?.commands?.some(
          (item) => item.name === "review",
        )
      )
        throw Error("Claude did not discover the installed user skill");
      return true;
    },
  );
  console.log("Claude Code discovered the user skill in a fresh session.");
}
main().catch((error) => {
  process.stderr.write(error.message + "\n");
  process.exitCode = 1;
});
