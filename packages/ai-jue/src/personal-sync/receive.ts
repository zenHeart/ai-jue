import os from "node:os";
import path from "node:path";
import { userRuntime } from "../paths";

/** A stale job must not inherit another account or fall back to its default runtime. */
async function receive(home: string, runtime: string, identity: string, job: string): Promise<void> {
  const user = os.userInfo();
  if (!home || !runtime || !job || path.resolve(home) !== home ||
      identity !== JSON.stringify([user.uid, user.username]) || userRuntime(home, runtime) !== runtime)
    throw new Error("Sync account or runtime mismatch.");
  // Service managers restore the login profile. Scope the child process to
  // the selected home before validating its signed binding and activation.
  process.env.HOME = process.env.USERPROFILE = home;
  if (os.homedir() !== home) throw new Error("Sync profile mismatch.");
  process.env.JUE_HOME = runtime;
  const { sync } = await import("./index");
  await sync({ _: [], $0: "jue", sync: true }, job);
}

if (require.main === module)
  receive(process.argv[2], process.argv[3], Buffer.from(process.argv[4] ?? "", "base64url").toString(), process.argv[5]).catch(error => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  });
