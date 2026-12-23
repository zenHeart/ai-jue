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

/** Only ESRCH proves that cleanup left no process in this probe's group. */
function groupGone(pid) {
  try {
    process.kill(-pid, 0);
    return false;
  } catch (error) {
    if (error.code === "ESRCH") return true;
    throw error;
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
  const waitForClose = () => Promise.race([closed, delay(500, false, { ref: false })]);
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
    finished = await waitForClose();
  } finally {
    clearTimeout(timer);
    child.stdin.destroy();
    // Closing the CLI pipes says nothing about helpers with independent stdio.
    if (child.pid && (process.platform !== "win32" || !finished)) {
      try {
        if (process.platform === "win32") child.kill();
        else process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if (process.platform !== "win32" && error.code === "EPERM") {
          // macOS can deny a group signal while the last process exits. Recheck
          // without signalling again, even if the CLI has already closed its pipes.
          await waitForClose();
          if (!groupGone(child.pid)) throw error;
        } else if (error.code !== "ESRCH") throw error;
      }
    }
  }
}

// Validate only the fixed smoke fixture. A same-name Claude command also appears in commands.
const description = "Review fixture";
const expectedHeaders = ["description: " + description, "name: review"];
function assertFixture() {
  if (fs.existsSync(path.join(home, ".claude/commands/review.md")))
    throw Error("Ambiguous Claude review command. Use a clean test profile.");
  const root = fs.realpathSync(home);
  for (const dir of [".agents", ".claude"]) {
    const folder = path.join(root, dir, "skills/review");
    const skill = path.join(folder, "SKILL.md");
    const reference = path.join(folder, "references/check.md");
    const invalid = new Error("Missing or incorrect " + dir + " user skill fixture or attachment");
    for (const file of [skill, reference]) {
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile() || fs.realpathSync(file) !== file)
        throw invalid;
    }
    const lines = fs.readFileSync(skill, "utf8").replace(/\r\n/g, "\n").split("\n");
    if (
      lines[0] !== "---" || lines[3] !== "---" ||
      !expectedHeaders.every((header) => lines.slice(1, 3).includes(header)) ||
      lines.slice(4).join("\n").trim() !== "version one" ||
      fs.readFileSync(reference, "utf8") !== "test marker"
    ) throw invalid;
  }
}

async function main() {
  assertInventoryHome(process.platform, home, require("node:os").userInfo().homedir);
  assertFixture();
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
      const skills = msg.result?.data
        ?.flatMap((d) => d.skills)
        .filter((s) => s.name === "review" && s.enabled === true);
      const skill = skills?.[0];
      if (
        skills?.length !== 1 || skill.scope !== "user" || skill.description !== description ||
        !path.isAbsolute(skill.path || "") || !fs.existsSync(skill.path) ||
        fs.realpathSync(skill.path) !== fs.realpathSync(path.join(home, ".agents/skills/review/SKILL.md"))
      )
        throw Error("Codex did not uniquely identify the installed user skill");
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
      const matches = msg.response.response?.commands?.filter((item) => item.name === "review");
      const skill = matches?.[0];
      if (
        msg.response.subtype !== "success" || matches?.length !== 1 ||
        skill.source !== "user" ||
        (skill.description !== description && skill.description !== description + " (user)")
      )
        throw Error("Claude did not uniquely identify the installed user skill");
      return true;
    },
  );
  // A correct inventory cannot compensate for a fixture changed during startup.
  assertFixture();
  console.log("Claude Code listed the user fixture in a fresh session. Both attachments match on disk.");
}
if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  });
}
module.exports = { assertInventoryHome, verify };
