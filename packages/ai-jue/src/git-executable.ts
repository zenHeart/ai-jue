import fs from "node:fs";
import path from "node:path";

/** Resolve Git explicitly on Windows where Node may not search PATHEXT for spawned commands. */
export function gitExecutable(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string {
  if (platform !== "win32") return "git";
  const pathValue = env.Path ?? env.PATH ?? "";
  for (const entry of pathValue.split(path.delimiter)) {
    const directory = entry.replace(/^"(.*)"$/, "$1");
    if (!directory) continue;
    const candidate = path.join(directory, "git.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  const programFiles = env.ProgramW6432 ?? env.ProgramFiles ?? "C:\\Program Files";
  for (const candidate of [
    path.join(programFiles, "Git", "cmd", "git.exe"),
    path.join(programFiles, "Git", "bin", "git.exe"),
    "C:\\app\\Git\\cmd\\git.exe",
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return "git.exe";
}
