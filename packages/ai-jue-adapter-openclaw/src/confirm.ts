import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { isWithinRoot, scopedArtifactKind, type ArtifactResult, type Confirmation, type ConfirmContext as CoreConfirmContext } from "ai-jue-core";
import {
  detectArtifactKind,
  isCompatibleBundleLayout,
  type OpenClawArtifactKind,
} from "./capabilities/layout";

export interface ConfirmContext extends CoreConfirmContext {
  /** Generic CLI plugin aliases are confirmed as OpenClaw compatible bundles. */
  artifactKind?: OpenClawArtifactKind | "plugin" | "bundle";
  /**
   * Isolated OpenClaw profile name (defaults to a per-process unique
   * value so concurrent test runs never collide). The profile state
   * lives at `~/.openclaw-<name>/openclaw.json` per OpenClaw's
   * `--profile` semantics — this is always an isolated dir we control,
   * never the operator's real `~/.openclaw/`.
   */
  profile?: string;
  /** Optional isolated home supplied by a caller; defaults to a temporary directory. */
  verificationHome?: string;
}

const TARGET = "openclaw";
const SAFE_PROFILE = /^[A-Za-z0-9._-]+$/;

function minimalEnvironment(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home };
  for (const key of ["PATH", "SystemRoot", "ComSpec", "PATHEXT", "TEMP", "TMP"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

function isRegularContained(root: string, candidate: string): boolean {
  try {
    if (!fs.lstatSync(candidate).isFile()) return false;
    const realRoot = fs.realpathSync(root);
    const realCandidate = fs.realpathSync(candidate);
    return isWithinRoot(realRoot, realCandidate);
  } catch {
    return false;
  }
}

function profileName(context: ConfirmContext): string {
  const value = context.profile ?? `jue-302-verify-${process.pid}-${Date.now()}`;
  if (!SAFE_PROFILE.test(value)) {
    throw new Error(`OpenClaw confirmation profile must be a safe name: ${value}`);
  }
  return value;
}

function verificationEnvironment(context: ConfirmContext): {
  root: string;
  owned: boolean;
  env: NodeJS.ProcessEnv;
} {
  const owned = context.verificationHome === undefined;
  const root = owned
    ? fs.mkdtempSync(path.join(os.tmpdir(), "jue-openclaw-confirm-home-"))
    : path.resolve(context.verificationHome!);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`OpenClaw verification home must be an existing directory: ${root}`);
  }
  const env = minimalEnvironment(root);
  return { root, owned, env };
}

function cleanupVerificationHome(root: string, owned: boolean): void {
  if (owned) fs.rmSync(root, { recursive: true, force: true });
}

function bundleMarker(root: string): { format: string; manifest: string } | undefined {
  const candidates = [
    ["claude", path.join(root, ".claude-plugin", "plugin.json")],
    ["codex", path.join(root, ".codex-plugin", "plugin.json")],
  ] as const;
  const found = candidates.find(([, marker]) => fs.existsSync(marker));
  if (!found) return undefined;
  return { format: found[0], manifest: found[1] };
}

function validateBundleStructure(root: string): string {
  const marker = bundleMarker(root);
  if (!marker || !isCompatibleBundleLayout(root)) {
    throw new Error(
      "OpenClaw compatible-bundle requires a Claude or Codex plugin marker.",
    );
  }
  if (!isRegularContained(root, marker.manifest)) {
    throw new Error("OpenClaw bundle marker must be a contained regular file.");
  }

  const hookRoot = path.join(root, "hooks");
  if (fs.existsSync(hookRoot)) {
    for (const entry of fs.readdirSync(hookRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const hookDir = path.join(hookRoot, entry.name);
      for (const fileName of ["HOOK.md", "handler.js"]) {
        if (!isRegularContained(root, path.join(hookDir, fileName))) {
          throw new Error(`OpenClaw hook ${entry.name} is missing ${fileName}.`);
        }
      }
    }
  }
  return `${marker.format} marker ${path.relative(root, marker.manifest).split(path.sep).join("/")}`;
}

/** A different installed plugin can have the expected format. Check one native record at a time. */
function bundleId(record: unknown, name: string, version: string | undefined, format: string): string | undefined {
  if (!record || typeof record !== "object") return;
  const entry = record as Record<string, unknown>;
  if (typeof entry.id !== "string" || !entry.id.trim() || (entry.name ?? entry.id) !== name) return;
  if (version !== undefined && entry.version !== version) return;
  if (entry.enabled !== true || entry.status !== "loaded") return;
  if (entry.format === "bundle" && entry.bundleFormat === format) return entry.id;
}

async function confirmCompatibleBundle(context: ConfirmContext): Promise<Confirmation> {
  let structure: string;
  try {
    structure = validateBundleStructure(context.artifactRoot);
  } catch (error) {
    return {
      target: TARGET,
      status: "failed",
      evidence: error instanceof Error ? error.message : String(error),
    };
  }

  const marker = bundleMarker(context.artifactRoot)!;
  let manifestName = "";
  let version: string | undefined;
  try {
    const manifest = JSON.parse(fs.readFileSync(marker.manifest, "utf8")) as { name?: unknown; version?: unknown };
    manifestName = typeof manifest.name === "string" ? manifest.name : "";
    if (manifest.version !== undefined && (typeof manifest.version !== "string" || !manifest.version.trim())) {
      return { target: TARGET, status: "failed", evidence: "Invalid bundle manifest version" };
    }
    version = manifest.version;
  } catch {
    return { target: TARGET, status: "failed", evidence: "bundle manifest contains invalid JSON" };
  }
  if (!manifestName.trim()) {
    return {
      target: TARGET,
      status: "failed",
      evidence: `bundle manifest ${marker.manifest} must contain a non-empty name`,
    };
  }

  let profile: string;
  try {
    profile = profileName(context);
  } catch (error) {
    return {
      target: TARGET,
      status: "failed",
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
  let verification: ReturnType<typeof verificationEnvironment>;
  try {
    verification = verificationEnvironment(context);
  } catch (error) {
    return {
      target: TARGET,
      status: "failed",
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
  const profileDir = path.join(verification.root, `.openclaw-${profile}`);
  let createdProfile = false;
  try {
    if (fs.existsSync(profileDir)) {
      return {
        target: TARGET,
        status: "failed",
        evidence: `refusing to reuse or remove existing OpenClaw profile ${profileDir}`,
      };
    }
    fs.mkdirSync(profileDir);
    createdProfile = true;
    // Older CLIs reject unknown options. Choose the invocation before any install side effect.
    const plugins = (...args: string[]) => execFileSync(
      "openclaw", ["--profile", profile, "plugins", ...args],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: verification.env },
    );
    const help = plugins("install", "--help");
    const options = /(?:^|\s)--accept-capabilities(?=\s|$)/.test(help) ? ["--accept-capabilities"] : [];
    plugins("install", context.artifactRoot, ...options);
    const identify = (record: unknown) => bundleId(record, manifestName, version, marker.format);
    const list = JSON.parse(plugins("list", "--json"));
    const entries: unknown = Array.isArray(list) ? list : list?.plugins;
    const ids = Array.isArray(entries)
      ? entries.map(identify).filter((id): id is string => id !== undefined)
      : [];
    if (ids.length !== 1) {
      return {
        target: TARGET,
        status: "failed",
        evidence: "Expected one loaded OpenClaw bundle matching the manifest name, version and format",
      };
    }
    const [id] = ids;
    const details = JSON.parse(plugins("inspect", id, "--json"));
    if (identify(details?.plugin) !== id) {
      return {
        target: TARGET,
        status: "failed",
        evidence: "OpenClaw plugin details differ from the expected loaded bundle",
      };
    }
    return {
      target: TARGET,
      status: "confirmed",
      evidence: `openclaw plugins install → list --json → inspect --json confirmed a loaded bundle (${structure}) in isolated profile`,
    };
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
    if (code === "ENOENT") {
      return {
        target: TARGET,
        status: "unconfirmed",
        evidence: `${structure}; OpenClaw CLI is unavailable, so native install/inspect was not run`,
      };
    }
    return {
      target: TARGET,
      status: "failed",
      evidence: "OpenClaw isolated bundle install, inventory, or inspect confirmation failed",
    };
  } finally {
    if (createdProfile) fs.rmSync(profileDir, { recursive: true, force: true });
    cleanupVerificationHome(verification.root, verification.owned);
  }
}

/**
 * OpenClaw 2026.5.5's strongest native confirmation without starting
 * the gateway is `openclaw config validate --json`. With `--profile
 * <name>`, openclaw reads its config from `~/.openclaw-<name>/openclaw.json`
 * (NOT from `OPENCLAW_CONFIG_PATH` — that env var is silently ignored
 * when `--profile` is given, which we just confirmed empirically). So we
 * copy the fixture's `openclaw.json` into the profile dir before invoking
 * the validator, and clean up afterwards. The operator's real
 * `~/.openclaw/openclaw.json` is never touched.
 */
export async function confirm(
  _results: ArtifactResult[],
  context: ConfirmContext,
): Promise<Confirmation> {
  const requestedKind = scopedArtifactKind(context, "workspace") ?? detectArtifactKind(context.artifactRoot);
  if (context.scope === "user") {
    return { target: TARGET, status: "unconfirmed", evidence: "Verify user skills and hooks in the OpenClaw workspace." };
  }
  if (["compatible-bundle", "plugin", "bundle"].includes(requestedKind)) {
    return confirmCompatibleBundle(context);
  }

  const fixtureConfig = path.join(context.artifactRoot, "openclaw.json");
  if (!fs.existsSync(fixtureConfig)) {
    return {
      target: TARGET,
      status: "unconfirmed",
      evidence: "no openclaw.json in fixture root (workspace has no MCP to confirm)",
    };
  }
  if (!isRegularContained(context.artifactRoot, fixtureConfig)) {
    return { target: TARGET, status: "failed", evidence: "openclaw.json must be a contained regular file" };
  }

  let profile: string;
  try {
    profile = profileName(context);
  } catch (error) {
    return {
      target: TARGET,
      status: "failed",
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
  let verification: ReturnType<typeof verificationEnvironment>;
  try {
    verification = verificationEnvironment(context);
  } catch (error) {
    return {
      target: TARGET,
      status: "failed",
      evidence: error instanceof Error ? error.message : String(error),
    };
  }
  const profileDir = path.join(verification.root, `.openclaw-${profile}`);
  let createdProfile = false;
  const profileConfig = path.join(profileDir, "openclaw.json");

  let out: string;
  let exitStatus: number | null = 0;
  try {
    if (fs.existsSync(profileDir)) {
      return {
        target: TARGET,
        status: "failed",
        evidence: `refusing to reuse or remove existing OpenClaw profile ${profileDir}`,
      };
    }
    fs.mkdirSync(profileDir);
    createdProfile = true;
    fs.copyFileSync(fixtureConfig, profileConfig);
    // `openclaw config validate --json` requires stdin to be a closed
    // pipe (not a TTY and not EOF) for the JSON result to be emitted;
    // when stdin is a TTY (e.g. in an interactive shell), openclaw stays
    // silent. Confirmed empirically against openclaw 2026.5.5.
    out = execFileSync(
      "openclaw",
      ["--profile", profile, "config", "validate", "--json"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: verification.env,
      },
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return { target: TARGET, status: "unconfirmed", evidence: "OpenClaw CLI is unavailable; native validation was not run" };
    }
    exitStatus = (error as { status?: number | null }).status ?? null;
    out = ((error as { stdout?: string | Buffer }).stdout?.toString() ?? "");
    return {
      target: TARGET,
      status: "failed",
      evidence: `OpenClaw isolated config validation failed with exit=${exitStatus ?? "unknown"}`,
    };
  } finally {
    if (createdProfile) {
      try {
        fs.rmSync(profileDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
    cleanupVerificationHome(verification.root, verification.owned);
  }

  let parsed: { valid?: boolean; issues?: unknown };
  try {
    parsed = JSON.parse(out) as { valid?: boolean; issues?: unknown };
  } catch {
    return {
      target: TARGET,
      status: "failed",
      evidence: "openclaw config validate --json returned non-JSON output",
    };
  }
  if (parsed.valid === true) {
    return {
      target: TARGET,
      status: "confirmed",
      evidence: "OpenClaw isolated config validation reported valid=true",
    };
  }
  return {
    target: TARGET,
    status: "failed",
    evidence: "OpenClaw isolated config validation reported valid=false",
  };
}
