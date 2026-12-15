import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

function xml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
/** Use the installed receiver by absolute path so a scheduled receive never resolves executables in an open project. */
export function schedule(enable: boolean, receiver: string, stateDir: string): void {
  const home = os.homedir();
  const label =
    "org.ai-jue.personal-sync." +
    createHash("sha256").update(stateDir).digest("hex").slice(0, 12);
  const node = process.execPath;
  if (process.platform === "darwin") {
    const dir = path.join(home, "Library/LaunchAgents");
    const file = path.join(dir, label + ".plist");
    const domain = "gui/" + process.getuid!();
    if (!enable) {
      if (fs.existsSync(file)) {
        execFileSync("launchctl", ["bootout", domain + "/" + label]);
        fs.unlinkSync(file);
      }
      return;
    }
    fs.mkdirSync(dir, { recursive: true });
    const args = [node, receiver, home]
      .map((x) => "<string>" + xml(x) + "</string>")
      .join("");
    fs.writeFileSync(
      file,
      '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>Label</key><string>' +
        label +
        "</string><key>ProgramArguments</key><array>" +
        args +
        "</array><key>StartInterval</key><integer>900</integer><key>RunAtLoad</key><true/><key>EnvironmentVariables</key><dict><key>PATH</key><string>" +
        xml(process.env.PATH ?? "/usr/bin:/bin") +
        "</string></dict></dict></plist>",
      { mode: 0o600 },
    );
    execFileSync("launchctl", ["bootstrap", domain, file]);
    execFileSync("launchctl", ["print", domain + "/" + label], {
      stdio: "pipe",
    });
  } else if (process.platform === "win32") {
    if (!enable) {
      execFileSync("schtasks", ["/Delete", "/TN", label, "/F"]);
      return;
    }
    const file = path.join(stateDir, "task.xml");
    const start = new Date().toISOString();
    const sid = execFileSync("whoami", ["/user", "/fo", "csv", "/nh"], {
      encoding: "utf8",
    }).match(/S-1-[0-9-]+/)?.[0];
    if (!sid) throw new Error("Could not identify the current Windows user.");
    const definition =
      '<?xml version="1.0" encoding="UTF-16"?><Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"><Triggers><TimeTrigger><Repetition><Interval>PT15M</Interval><StopAtDurationEnd>false</StopAtDurationEnd></Repetition><StartBoundary>' +
      start +
      "</StartBoundary><Enabled>true</Enabled></TimeTrigger><LogonTrigger><Enabled>true</Enabled><UserId>" +
      sid +
      '</UserId></LogonTrigger></Triggers><Principals><Principal id="Author"><UserId>' +
      sid +
      '</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals><Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT10M</ExecutionTimeLimit><Priority>5</Priority></Settings><Actions Context="Author"><Exec><Command>' +
      xml(node) +
      "</Command><Arguments>" +
      xml('"' + receiver + '" "' + home + '"') +
      "</Arguments><WorkingDirectory>" +
      xml(stateDir) +
      "</WorkingDirectory></Exec></Actions></Task>";
    fs.writeFileSync(file, Buffer.from("\ufeff" + definition, "utf16le"));
    try {
      execFileSync("schtasks", ["/Create", "/TN", label, "/XML", file, "/F"]);
      execFileSync("schtasks", ["/Query", "/TN", label, "/XML"], {
        stdio: "pipe",
      });
    } finally {
      fs.unlinkSync(file);
    }
  } else if (process.platform === "linux") {
    const dir = path.join(
      process.env.XDG_CONFIG_HOME || path.join(home, ".config"),
      "systemd/user",
    );
    const service = path.join(dir, label + ".service"),
      timer = path.join(dir, label + ".timer");
    if (enable) {
      const quote = (s: string) =>
        '"' +
        s
          .replace(/[%]/g, "%%")
          .replace(/\$/g, "$$$$")
          .replace(/["\\]/g, "\\$&") +
        '"';
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        service,
        "[Service]\nType=oneshot\nExecStart=" +
          quote(node) +
          " " +
          quote(receiver) +
          " " + quote(home) + "\n",
      );
      fs.writeFileSync(
        timer,
        "[Timer]\nOnStartupSec=1min\nOnUnitActiveSec=15min\n[Install]\nWantedBy=timers.target\n",
      );
      execFileSync("systemctl", ["--user", "daemon-reload"]);
      execFileSync("systemctl", [
        "--user",
        "enable",
        "--now",
        label + ".timer",
      ]);
      execFileSync("systemctl", ["--user", "is-active", label + ".timer"]);
    } else {
      execFileSync("systemctl", [
        "--user",
        "disable",
        "--now",
        label + ".timer",
      ]);
      fs.rmSync(service, { force: true });
      fs.rmSync(timer, { force: true });
      execFileSync("systemctl", ["--user", "daemon-reload"]);
    }
  } else throw new Error("No user scheduler available on this platform.");
}
