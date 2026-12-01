import fs from "fs";
import path from "path";
import { assertNoLiteralCredentials, hashArtifactContent } from "ai-jue-core";
import type { ArtifactChange, CapabilityMapping } from "ai-jue-core";

/**
 * Hermes cron jobs live at `<workspace>/cron/jobs.json` (verified
 * against a redacted Hermes `cron/jobs.json` fixture — a top-level JSON
 * object mapping job_id → {name, prompt, schedule, repeat, deliver,
 * enabled, model, provider, base_url, skills, created_at}). Each
 * schedule is a standard cron string (e.g. "0 23 * * *").
 *
 * `cron` is Hermes-private and lives under the target-private escape hatch
 * `tools.hermes.cron` (passed into `write()` via `WriteContext.toolsConfig`
 * and populated back onto `ReadContext.tools.hermes.cron` on `read()`), not
 * on the closed six-capability `CanonicalDocument` top level. The mapping
 * remains a full-file pass-through so the round-trip stays byte-exact.
 */
export interface HermesCronJobEntry {
  name?: string;
  prompt?: string;
  schedule?: string;
  repeat?: number;
  deliver?: string;
  enabled?: boolean;
  model?: string | null;
  provider?: string | null;
  base_url?: string | null;
  skills?: string[];
  created_at?: string;
  [key: string]: unknown;
}

export type HermesCronJobs = Record<string, HermesCronJobEntry>;

export interface HermesToolsConfig {
  cron?: HermesCronJobs;
  [key: string]: unknown;
}

/**
 * Extracts and validates `tools.hermes.cron` from `WriteContext.toolsConfig`.
 * Fails explicitly when `cron` is present with a non-object value instead of
 * silently dropping or writing malformed JSON.
 */
export function extractHermesCron(
  toolsConfig: Record<string, unknown> | undefined,
): HermesCronJobs | undefined {
  if (!toolsConfig || toolsConfig.cron === undefined) return undefined;
  const value = toolsConfig.cron;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      'Hermes tools.hermes.cron must be an object mapping job_id to job entries.',
    );
  }
  for (const [jobId, job] of Object.entries(value as Record<string, unknown>)) {
    if (!jobId || jobId === "." || jobId === ".." || jobId.includes("/") || jobId.includes("\\") || jobId.includes("\0")) {
      throw new Error(`Hermes tools.hermes.cron job "${jobId}" must be a non-empty path-safe string.`);
    }
    if (!job || typeof job !== "object" || Array.isArray(job)) {
      throw new Error(`tools.hermes.cron job "${jobId}" must be an object`);
    }
    try {
      assertNoLiteralCredentials(job, `Hermes cron job "${jobId}"`);
    } catch {
      throw new Error(
        `Hermes tools.hermes.cron job "${jobId}" must reference a runtime environment variable`,
      );
    }
  }
  return value as HermesCronJobs;
}

export function cron(): CapabilityMapping<HermesCronJobs> {
  return {
    read(root) {
      const filePath = path.join(root, "cron", "jobs.json");
      if (!fs.existsSync(filePath)) return undefined;
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
        return parsed as HermesCronJobs;
      } catch {
        return undefined;
      }
    },
    write(root, value, target, scope = "project"): ArtifactChange[] {
      const filePath = path.join(root, "cron", "jobs.json");
      const exists = fs.existsSync(filePath);
      const existingRaw = exists ? fs.readFileSync(filePath, "utf8") : undefined;
      const newRaw = JSON.stringify(value, null, 2) + "\n";
      if (existingRaw !== undefined && existingRaw === newRaw) return [];
      return [
        {
          target,
          kind: exists ? "update" : "create",
          ownership: "full",
          scope,
          path: "cron/jobs.json",
          beforeHash: existingRaw === undefined ? null : hashArtifactContent(existingRaw),
          afterHash: hashArtifactContent(newRaw),
          content: newRaw,
          risk: "low",
          requiresApproval: false,
          atomicState: "planned",
        },
      ];
    },
  };
}
