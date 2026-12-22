import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { scopedArtifactKind } from "ai-jue-core";
import type { ArtifactResult, Confirmation, ConfirmContext as CoreConfirmContext } from "ai-jue-core";

export interface ConfirmContext extends CoreConfirmContext {
  artifactKind?: "project" | "plugin";
}

const TARGET = "antigravity";

function isolatedEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home };
  for (const key of ["PATH", "SystemRoot", "ComSpec", "PATHEXT", "TEMP", "TMP"]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

/** Validate directly so even the first Agy process runs with an isolated home. */
export async function confirm(_results: ArtifactResult[], context: ConfirmContext): Promise<Confirmation> {
  if (scopedArtifactKind(context, "project") !== "plugin") {
    return {
      target: TARGET,
      status: "unconfirmed",
      evidence: "Verify project and user skills in the Antigravity desktop app after reloading the workspace.",
    };
  }
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-antigravity-confirm-home-"));
  try {
    execFileSync("agy", ["plugin", "validate", "--strict", "--json", path.resolve(context.artifactRoot)], {
      env: isolatedEnv(home),
      cwd: home,
      stdio: "ignore",
      killSignal: "SIGKILL",
      timeout: 30_000,
    });
    return {
      target: TARGET,
      status: "confirmed",
      evidence: "agy plugin validate --strict --json passed against the generated plugin directory with an isolated HOME.",
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT") {
      return { target: TARGET, status: "unconfirmed", evidence: "agy CLI is unavailable on PATH; plugin validation was not run." };
    }
    // Native errors can contain absolute paths and excerpts from user files.
    const evidence = code === "ETIMEDOUT"
      ? "Agy plugin validation timed out after 30 seconds."
      : "Agy plugin validation failed. Run agy plugin validate --strict --json . in the plugin directory for details.";
    return { target: TARGET, status: "failed", evidence };
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}
