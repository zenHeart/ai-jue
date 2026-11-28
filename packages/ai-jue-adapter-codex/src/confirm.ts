import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import type { ArtifactResult, Confirmation, ConfirmContext as CoreConfirmContext } from "ai-jue-core";

export interface ConfirmContext extends CoreConfirmContext {
  artifactKind?: "project" | "plugin";
}

const TARGET = "codex";
const MARKETPLACE_NAME = "jue-codex-confirm";
const SAFE_PLUGIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

interface ParsedCodexPluginManifest {
  name: string;
  version: string;
  description: string;
}

/**
 * Builds a minimal subprocess environment so `codex` runs against an isolated
 * `CODEX_HOME` without inheriting caller credentials or unrelated host env vars.
 */
function minimalEnvironment(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home, CODEX_HOME: home };
  for (const key of ["PATH", "SystemRoot", "ComSpec", "PATHEXT", "TEMP", "TMP"]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

function isRegularContained(root: string, candidate: string): boolean {
  try {
    if (!fs.lstatSync(candidate).isFile()) return false;
    const realRoot = fs.realpathSync(root);
    const realCandidate = fs.realpathSync(candidate);
    const relative = path.relative(realRoot, realCandidate);
    return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
  } catch {
    return false;
  }
}

function isEnoent(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as NodeJS.ErrnoException).code === "ENOENT");
}

function readPluginManifest(
  artifactRoot: string,
): { manifest: ParsedCodexPluginManifest } | { failure: Confirmation } {
  const manifestPath = path.join(artifactRoot, ".codex-plugin", "plugin.json");
  if (!fs.existsSync(manifestPath)) {
    return {
      failure: { target: TARGET, status: "failed", evidence: "no .codex-plugin/plugin.json in artifact root" },
    };
  }
  if (!isRegularContained(artifactRoot, manifestPath)) {
    return {
      failure: {
        target: TARGET,
        status: "failed",
        evidence: ".codex-plugin/plugin.json must be a contained regular file",
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return {
      failure: {
        target: TARGET,
        status: "failed",
        evidence: ".codex-plugin/plugin.json contains invalid JSON",
      },
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      failure: {
        target: TARGET,
        status: "failed",
        evidence: ".codex-plugin/plugin.json must be a JSON object",
      },
    };
  }

  const record = parsed as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name || !SAFE_PLUGIN_NAME.test(name)) {
    return {
      failure: {
        target: TARGET,
        status: "failed",
        evidence: ".codex-plugin/plugin.json must contain a valid plugin name",
      },
    };
  }

  const version = typeof record.version === "string" ? record.version.trim() : "";
  if (!version) {
    return {
      failure: {
        target: TARGET,
        status: "failed",
        evidence: ".codex-plugin/plugin.json must contain a non-empty version",
      },
    };
  }

  const description =
    typeof record.description === "string" && record.description.trim()
      ? record.description.trim()
      : "Codex plugin confirmation";

  return { manifest: { name, version, description } };
}

/**
 * Codex has no `codex plugin validate` subcommand. For Plugin Artifacts we
 * therefore parse `.codex-plugin/plugin.json`, copy the real generated Artifact
 * into an isolated throwaway marketplace, install it via
 * `codex plugin marketplace add <local>` + `codex plugin add <name>` into an
 * isolated `CODEX_HOME`, and assert the installed Plugin appears in
 * `codex plugin list --json` with `installed: true, enabled: true`.
 *
 * When the `codex` CLI is unavailable (`ENOENT`), we honestly report
 * `unconfirmed` rather than failing a generated Artifact. For project scope
 * there is no equivalent native validator, so we also report `unconfirmed`.
 */
export async function confirm(
  _results: ArtifactResult[],
  context: ConfirmContext,
): Promise<Confirmation> {
  if ((context.artifactKind ?? "project") !== "plugin") {
    return { target: TARGET, status: "unconfirmed" };
  }

  const manifestResult = readPluginManifest(context.artifactRoot);
  if ("failure" in manifestResult) {
    return manifestResult.failure;
  }
  const { manifest } = manifestResult;

  let scratchHome: string | undefined;
  let marketplaceRoot: string | undefined;
  try {
    scratchHome = fs.mkdtempSync(path.join(os.tmpdir(), "jue-codex-confirm-home-"));
    marketplaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jue-codex-confirm-mkt-"));

    // Stage the real artifact inside the throwaway marketplace so Codex
    // parses and installs the actual generated plugin rather than an inline probe.
    const stagedPluginRoot = path.join(marketplaceRoot, "plugin");
    fs.cpSync(context.artifactRoot, stagedPluginRoot, { recursive: true });
    fs.mkdirSync(path.join(marketplaceRoot, ".agents", "plugins"), { recursive: true });
    fs.writeFileSync(
      path.join(marketplaceRoot, ".agents", "plugins", "marketplace.json"),
      JSON.stringify({
        name: MARKETPLACE_NAME,
        interface: { displayName: "ai-jue Codex plugin confirmation" },
        plugins: [
          {
            name: manifest.name,
            description: manifest.description,
            version: manifest.version,
            source: { source: "local", path: "./plugin" },
            policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
          },
        ],
      }),
    );

    const env = minimalEnvironment(scratchHome);
    let out: string;
    try {
      execFileSync("codex", ["plugin", "marketplace", "add", marketplaceRoot], {
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 20_000,
      });
      execFileSync(
        "codex",
        ["plugin", "add", manifest.name, "--marketplace", MARKETPLACE_NAME],
        {
          env,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          timeout: 20_000,
        },
      );
      out = execFileSync("codex", ["plugin", "list", "--json"], {
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 20_000,
      });
    } catch (error) {
      if (isEnoent(error)) {
        return {
          target: TARGET,
          status: "unconfirmed",
          evidence: "codex CLI is unavailable on PATH; native plugin confirmation was not run",
        };
      }
      const message = error instanceof Error ? error.message : String(error);
      return { target: TARGET, status: "failed", evidence: message.slice(0, 500) };
    }

    let parsed: {
      installed?: Array<{
        name?: string;
        marketplaceName?: string;
        installed?: boolean;
        enabled?: boolean;
        version?: string;
      }>;
    };
    try {
      parsed = JSON.parse(out);
    } catch {
      return {
        target: TARGET,
        status: "failed",
        evidence: `codex plugin list --json returned non-JSON: ${out.trim().slice(0, 500)}`,
      };
    }

    const found = Array.isArray(parsed?.installed)
      ? parsed.installed.find(
          (p) =>
            p &&
            p.name === manifest.name &&
            (p.marketplaceName === undefined || p.marketplaceName === MARKETPLACE_NAME),
        )
      : undefined;
    if (!found) {
      return {
        target: TARGET,
        status: "failed",
        evidence: `codex plugin list did not include installed plugin "${manifest.name}"`,
      };
    }
    if (!found.installed || !found.enabled) {
      return {
        target: TARGET,
        status: "failed",
        evidence: `installed=${String(found.installed)} enabled=${String(found.enabled)}`,
      };
    }
    return {
      target: TARGET,
      status: "confirmed",
      evidence: `codex ${found.name}@${found.version ?? manifest.version} installed+enabled via isolated CODEX_HOME marketplace add → plugin add → plugin list --json`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { target: TARGET, status: "failed", evidence: message.slice(0, 500) };
  } finally {
    if (scratchHome) fs.rmSync(scratchHome, { recursive: true, force: true });
    if (marketplaceRoot) fs.rmSync(marketplaceRoot, { recursive: true, force: true });
  }
}
