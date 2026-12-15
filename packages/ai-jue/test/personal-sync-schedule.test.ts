import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { schedule } from "../src/personal-sync/schedule";

const { command } = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("node:child_process", () => ({ execFileSync: command }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  command.mockReset();
});

it.each(["darwin", "win32", "linux"] as const)(
  "registers the user CLI and removes the %s schedule",
  (platform) => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-schedule-"));
    const cli = path.join(home, "space & directory", "receive.js");
    try {
      vi.spyOn(os, "homedir").mockReturnValue(home);
      vi.stubEnv("XDG_CONFIG_HOME", path.join(home, ".config"));
      vi.stubGlobal(
        "process",
        Object.create(process, {
          platform: { value: platform },
          getuid: { value: () => 501 },
        }),
      );
      let xml = "";
      command.mockImplementation((program: string, args: string[]) => {
        if (program === "whoami") return '"user","S-1-5-21-1234"';
        if (args.includes("/Create"))
          xml = fs.readFileSync(args[args.indexOf("/XML") + 1], "utf16le");
        return "";
      });
      const job = "12345678-aaaa-bbbb-cccc-123456789abc";
      schedule(true, cli, home, job);
      if (platform === "win32") {
        expect(xml).toContain(job);
        expect(xml).toContain("PT15M");
        expect(xml).toContain("<Priority>5</Priority>");
        expect(xml).toContain("<ExecutionTimeLimit>PT10M</ExecutionTimeLimit>");
        expect(xml).toContain(
          "<WorkingDirectory>" +
            home.replace(/&/g, "&amp;") +
            "</WorkingDirectory>",
        );
        expect(xml).toContain("InteractiveToken");
        expect(xml).toContain("space &amp; directory");
        expect(xml).toContain("receive.js&quot; &quot;" + home.replace(/&/g, "&amp;") + "&quot;");
      } else {
        const dir =
          platform === "darwin"
            ? path.join(home, "Library/LaunchAgents")
            : path.join(home, ".config/systemd/user");
        const files = fs.readdirSync(dir);
        const text = files
          .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
          .join("");
        expect(text).toContain(
          platform === "darwin"
            ? "<integer>900</integer>"
            : "OnUnitActiveSec=15min",
        );
        expect(text).toContain(job);
        expect(text).toContain("receive.js");
        // systemd quotes backslashes when this fixture runs on Windows.
        const homeArg = platform === "darwin"
          ? "<string>" + home.replace(/&/g, "&amp;") + "</string>"
          : JSON.stringify(home);
        expect(text).toContain(homeArg);
      }
      expect(command.mock.calls.flat(2).join(" ")).toContain(job);
      schedule(false, cli, home, job);
      expect(command.mock.calls.flat(2)).toContain(
        platform === "darwin"
          ? "bootout"
          : platform === "win32"
            ? "/Delete"
            : "disable",
      );
      // Failed verification must unwind only this attempt, including native registration.
      const verify = platform === "darwin" ? "print" : platform === "win32" ? "/Query" : "is-active";
      const remove = platform === "darwin" ? "bootout" : platform === "win32" ? "/Delete" : "disable";
      command.mockClear();
      command.mockImplementation((program: string, args: string[]) => {
        if (program === "whoami") return '"user","S-1-5-21-1234"';
        if (args.includes(verify)) throw new Error("not active");
        return "";
      });
      expect(() => schedule(true, cli, home, job)).toThrow("not active");
      expect(command.mock.calls.flat(2)).toContain(remove);
      expect(fs.readdirSync(home, { recursive: true }).some(file => String(file).includes(job))).toBe(false);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  },
);
