import os from "node:os";
import path from "node:path";

/** A scheduler starts with its own profile. Bind the original home before loading
 * any configuration, and never fall back to another user's sync state. */
async function receive(home: string): Promise<void> {
  if (!home || !path.isAbsolute(home)) throw new Error("Missing sync home.");
  process.env.HOME = process.env.USERPROFILE = home;
  if (path.resolve(os.homedir()) !== path.resolve(home))
    throw new Error("Sync home mismatch.");
  const { runCli } = await import("../cli");
  await runCli(["apply", "--sync"]);
}

if (require.main === module)
  receive(process.argv[2]).catch((error) => {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  });
