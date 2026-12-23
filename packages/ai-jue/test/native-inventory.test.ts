import { expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const { assertInventoryHome, verify } = createRequire(import.meta.url)(
  "../../../scripts/verify-personal-skill.js",
);

it("blocks redirected Windows homes before starting Codex", () => {
  expect(() => assertInventoryHome("win32", "C:\\fixture", "C:\\profile"))
    .toThrow(/Windows.*profile/);
  expect(() => assertInventoryHome("win32", "c:\\Fixture\\", "C:\\fixture"))
    .not.toThrow();
  expect(() => assertInventoryHome("darwin", "/fixture", "/profile"))
    .not.toThrow();
});

it.skipIf(process.platform === "win32")("ends a stalled inventory process and its helper on timeout", async () => {
  // The group belongs only to this probe. Even a helper that ignores TERM must exit.
  const script = `
    process.on("SIGTERM", () => {});
    const helper = require("node:child_process").spawn(process.execPath,
      ["-e", "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
      { stdio: "ignore" });
    console.log(JSON.stringify({ pid: process.pid, helper: helper.pid }));
    setInterval(() => {}, 1000);
  `;
  let pids: number[] = [];
  try {
    await expect(verify(process.execPath, ["-e", script], {}, (msg: {pid: number; helper: number}) => {
      pids = [msg.pid, msg.helper];
      return false;
    }, 800)).rejects.toThrow(/timed out/);
    expect(pids).toHaveLength(2);
    await expect.poll(() => pids.every((pid) => !running(pid)), { timeout: 2000 }).toBe(true);
  } finally {
    for (const pid of pids) if (running(pid)) process.kill(pid, "SIGKILL");
  }
}, 4000);

function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

it("accepts a completed inventory without waiting for stdin to close", async () => {
  await verify(process.execPath, ["-e", 'console.log(JSON.stringify({ready:true}));process.stdin.resume()'],
    {}, (msg: {ready: boolean}) => msg.ready, 2000);
});

it("reports malformed replies without echoing their contents", async () => {
  const probe = verify(process.execPath, ["-e", 'console.log("fixture-private")'],
    {}, () => false, 2000);
  await expect(probe).rejects.toThrow(/sent invalid JSON$/);
});

it.skipIf(process.platform === "win32").each(["gone", "alive", "denied"])(
  "rechecks the probe group after a denied cleanup signal (%s)",
  async (state) => {
    const kill = process.kill.bind(process);
    const denied = Object.assign(new Error("cleanup denied"), { code: "EPERM" });
    const calls: number[] = [];
    const signal = vi.spyOn(process, "kill").mockImplementation((pid, sig) => {
      if (pid >= 0) return kill(pid, sig);
      calls.push(pid);
      if (sig === "SIGKILL" || state === "denied") throw denied;
      if (state === "alive") return true;
      return kill(pid, sig);
    });
    try {
      const probe = verify(process.execPath, ["-e", 'console.log("malformed")'], {}, () => false, 2000);
      await expect(probe).rejects.toThrow(state === "gone" ? /sent invalid JSON$/ : /cleanup denied/);
      expect(calls).toEqual([expect.any(Number), calls[0]]);
      expect(signal).toHaveBeenLastCalledWith(calls[0], 0);
    } finally {
      signal.mockRestore();
    }
  },
);

it("rejects a missing Windows fixture instead of looking in the current directory", () => {
  expect(() => assertInventoryHome("win32", "", "C:\\profile")).toThrow(/Windows profile/);
  expect(() => assertInventoryHome("win32", ".", "C:\\profile")).toThrow(/Windows profile/);
});

it.skipIf(process.platform === "win32")("bounds cleanup when a successful probe ignores TERM", async () => {
  const script = `
    process.on("SIGTERM", () => {});
    console.log(JSON.stringify({pid:process.pid}));
    setInterval(() => {}, 1000);
  `;
  let pid = 0;
  try {
    await verify(process.execPath, ["-e", script], {}, (msg: { pid: number }) => {
      pid = msg.pid;
      return true;
    }, 2000);
    expect(pid).toBeGreaterThan(0);
    await expect.poll(() => running(pid), { timeout: 1500 }).toBe(false);
  } finally {
    if (pid && running(pid)) process.kill(pid, "SIGKILL");
  }
});

it("passes Windows command lookup variables without inheriting unrelated values", async () => {
  vi.stubEnv("PATHEXT", ".COM;.EXE;.BAT;.CMD");
  vi.stubEnv("ComSpec", "fixture-cmd.exe");
  vi.stubEnv("JUE_UNRELATED_FIXTURE", "ignored");
  try {
    const script = `
      console.log(JSON.stringify({
        extensions: process.env.PATHEXT === ".COM;.EXE;.BAT;.CMD",
        shell: process.env.ComSpec === "fixture-cmd.exe",
        isolated: process.env.JUE_UNRELATED_FIXTURE === undefined,
      }));
    `;
    await verify(process.execPath, ["-e", script], {}, (result: unknown) => {
      expect(result).toEqual({ extensions: true, shell: true, isolated: true });
      return true;
    }, 3000);
  } finally {
    vi.unstubAllEnvs();
  }
});

it.skipIf(process.platform === "win32")("cleans up a helper after the inventory CLI exits normally", async () => {
  const script = `
    const helper = require("node:child_process").spawn(process.execPath,
      ["-e", "setInterval(()=>{},1000)"], { stdio: "ignore" });
    helper.unref();
    console.log(JSON.stringify({ pid: helper.pid }));
    process.stdin.resume();
  `;
  let pid = 0;
  try {
    await verify(process.execPath, ["-e", script], {}, (msg: { pid: number }) => {
      pid = msg.pid;
      return true;
    }, 2000);
    expect(pid).toBeGreaterThan(0);
    await expect.poll(() => running(pid), { timeout: 1500 }).toBe(false);
  } finally {
    if (pid && running(pid)) process.kill(pid, "SIGKILL");
  }
});

it.skipIf(process.platform === "win32")("requires both user fixtures and matching native inventories", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-inventory-"));
  const cwd = path.join(home, "empty");
  const script = fileURLToPath(new URL("../../../scripts/verify-personal-skill.js", import.meta.url));
  const put = (file: string, body: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  };
  const probe = () => spawnSync(process.execPath, [script], {
    cwd, env: { HOME: home, PATH: home }, encoding: "utf8", timeout: 3000,
  });
  const codex = path.join(home, ".agents/skills/review/SKILL.md");
  const claude = path.join(home, ".claude/skills/review/SKILL.md");
  const reference = path.join(path.dirname(claude), "references/check.md");
  const body = "---\ndescription: Review fixture\nname: review\n---\n\nversion one";
  const entry = { name: "review", description: "Review fixture", source: "user" };
  // Reuse one executable so first launches of newly written scripts do not
  // consume the probe timeout on macOS. Only the two fixture links are on PATH.
  const stub = fileURLToPath(new URL("./fixtures/inventory-client.sh", import.meta.url));
  function client(name: string, reply: object) {
    put(path.join(home, name + ".json"), JSON.stringify(reply) + "\n");
  }
  function inventory(commands: object[], scope = "user") {
    client("codex", { id: 2, result: { data: [{ skills: [
      { name: "review", description: entry.description, path: codex, scope, enabled: true },
    ] }] } });
    client("claude", { type: "control_response", response: {
      request_id: "jue-probe", subtype: "success", response: { commands },
    } });
  }
  try {
    for (const name of ["codex", "claude"]) fs.symlinkSync(stub, path.join(home, name));
    fs.mkdirSync(cwd);
    put(codex, body);
    put(path.join(path.dirname(codex), "references/check.md"), "test marker");
    put(claude, body.replaceAll("\n", "\r\n"));
    inventory([{ ...entry, description: "Review fixture (user)" }]);
    expect(probe().status, "missing Claude attachment").toBe(1);
    expect(fs.existsSync(path.join(home, ".codex"))).toBe(false);
    put(reference, "stale");
    expect(probe().status, "stale Claude attachment").toBe(1);
    put(reference, "test marker");
    expect(probe().status).toBe(0);
    put(claude, body.replace("version one", "fixture-private"));
    const invalid = probe();
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).not.toContain("fixture-private");
    put(claude, body);
    fs.unlinkSync(reference);
    fs.symlinkSync(path.join(path.dirname(codex), "references/check.md"), reference);
    expect(probe().status, "symlinked attachment").toBe(1);
    fs.unlinkSync(reference);
    put(reference, "test marker");
    inventory([entry], "repo");
    expect(probe().status, "wrong Codex scope").toBe(1);
    for (const commands of [[{ ...entry, source: "project" }], [{ ...entry, description: "Other" }], [entry, entry]]) {
      inventory(commands);
      expect(probe().status, JSON.stringify(commands)).toBe(1);
    }
    inventory([entry]);
    expect(probe().status).toBe(0);
    put(path.join(home, ".claude/commands/review.md"), body);
    expect(probe().status, "ambiguous command").toBe(1);
    fs.unlinkSync(claude);
    expect(probe().status, "command only").toBe(1);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
