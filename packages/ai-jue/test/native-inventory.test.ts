import { expect, it, vi } from "vitest";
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
