// Native inventory probe for the isolated homes created by smoke-personal-sync.
// No model request, provider token, or user project is needed.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const { setTimeout: delay } = require("node:timers/promises");
const home = process.env.HOME;
const cwd = process.cwd();

/** Codex uses the Windows account profile for .agents even when Node sees a redirected HOME. */
function assertInventoryHome(platform, fixture, profile) {
  if (platform !== "win32") return;
  if (!fixture || !profile || !path.win32.isAbsolute(fixture) || path.win32.relative(profile, fixture)) {
    throw Error(
      "Windows profile differs from the fixture home. Native discovery is unverified. " +
      "Run the inventory check in a dedicated test account with fixtures under its system profile.",
    );
  }
}

async function verify(agent, args, initial, inspect, timeoutMs = 20000) {
  const child = spawn(agent, args, {
    cwd,
    // A CLI can leave helpers holding the pipe after its own process exits.
    detached: process.platform !== "win32",
    stdio: ["pipe", "pipe", "ignore"],
    env: {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      SystemRoot: process.env.SystemRoot,
      // Constrained PowerShell needs the executable search rules for nested commands.
      ComSpec: process.env.ComSpec,
      PATHEXT: process.env.PATHEXT,
      CODEX_HOME: path.join(home, ".codex"),
      CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    },
  });
  const send = (obj) => child.stdin.write(JSON.stringify(obj) + "\n");
  const closed = new Promise((resolve) => child.once("close", () => resolve(true)));
  let timer;
  let finished = false;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error(agent + " inventory timed out")),
        timeoutMs,
      );
      child.once("error", reject);
      child.stdin.on("error", reject);
      child.once("exit", (code) => {
        reject(new Error(agent + " exited " + code));
      });
      readline.createInterface({ input: child.stdout }).on("line", (line) => {
        try {
          if (inspect(JSON.parse(line), send)) {
            resolve();
          }
        } catch (error) {
          reject(error instanceof SyntaxError ? new Error(agent + " sent invalid JSON") : error);
        }
      });
      send(initial);
    });
    // Allow a normal CLI shutdown, but bound the wait even after a valid reply.
    child.stdin.end();
    finished = await Promise.race([closed, delay(500, false, { ref: false })]);
  } finally {
    clearTimeout(timer);
    child.stdin.destroy();
    // Closing the CLI pipes says nothing about helpers with independent stdio.
    if (child.pid && (process.platform !== "win32" || !finished)) {
      try {
        if (process.platform === "win32") child.kill();
        else process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  }
}
async function main() {
  assertInventoryHome(process.platform, home, require("node:os").userInfo().homedir);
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
if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  });
}
module.exports = { assertInventoryHome, verify };
