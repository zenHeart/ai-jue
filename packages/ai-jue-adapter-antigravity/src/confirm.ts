import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import type { ArtifactResult, Confirmation, ConfirmContext as CoreConfirmContext } from "ai-jue-core";

export interface ConfirmContext extends CoreConfirmContext {
  artifactKind?: "project" | "plugin";
}

const TARGET = "antigravity";

function hasCli(): boolean {
  try {
    execFileSync("agy", ["--version"], { stdio: "ignore", timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

function isolatedEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home };
  for (const key of ["PATH", "SystemRoot", "ComSpec", "PATHEXT", "TEMP", "TMP"]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

export async function confirm(_results: ArtifactResult[], context: ConfirmContext): Promise<Confirmation> {
  if ((context.artifactKind ?? "project") !== "plugin") {
    return {
      target: TARGET,
      status: "unconfirmed",
      evidence: "Antigravity has no documented headless validator for project customizations; plugin validation is available.",
    };
  }
  if (!hasCli()) {
    return { target: TARGET, status: "unconfirmed", evidence: "agy CLI is unavailable on PATH; plugin validation was not run." };
  }
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "jue-antigravity-confirm-home-"));
  try {
    execFileSync("agy", ["plugin", "validate", "--strict", "--json", context.artifactRoot], {
      env: isolatedEnv(home),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30_000,
    });
    return {
      target: TARGET,
      status: "confirmed",
      evidence: "agy plugin validate --strict --json passed against the generated plugin directory with an isolated HOME.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { target: TARGET, status: "failed", evidence: message.slice(0, 500) };
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}
