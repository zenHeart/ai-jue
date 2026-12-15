import { Arguments, CommandBuilder } from "yargs";
import os from "os";
import fs from "fs";
import path from "path";
import pc from "picocolors";
import { checkExecution, diagnoseLinkPattern } from "ai-jue-core";
import type {
  ApplyScope,
  CanonicalDocument,
  CapabilitySupport,
  AdapterMetadata,
  ExecutionStatus,
  LinkPatternFinding,
} from "ai-jue-core";
import { logger } from "../logger";
import { initI18n, t } from "../i18n";
import { loadConfig, MergedConfig, toCanonicalDocument } from "../config";
import { resolveFinalConfig } from "../resolver";
import { resolveAdapterWriteContext } from "../core-apply";
import {
  ExtensionPackageIssue,
  loadCapabilityRegistry,
  loadExtensionGuarded,
  resolveExtensionPackage,
} from "../extension-loader";
import { RESOLVED_EXTENSION_CAPABILITIES } from "../resolver";

export const command = "inspect";
export const describe = ""; // Managed in cli.ts for dynamic translation

export interface ExtensionAdapterDiagnostic {
  id: string;
  capabilities: CapabilitySupport;
  metadata?: AdapterMetadata;
}

export interface ApplyReadinessDiagnostic {
  adapterId: string;
  scope: ApplyScope;
  artifactKind: string;
  status: ExecutionStatus;
  pendingCount: number;
  conflictCount: number;
  unauthorizedCount: number;
}

export interface ExtensionDiagnostics {
  name: string;
  version: string;
  packageDir: string;
  packageJsonPath: string;
  entryPath: string;
  peerRange: string | null;
  hostCoreVersion: string;
  issues: ExtensionPackageIssue[];
  adapters: ExtensionAdapterDiagnostic[];
  applyReadiness?: ApplyReadinessDiagnostic;
}

export interface ApplyCheckInput {
  canonical: CanonicalDocument;
  config?: MergedConfig;
  projectDirectory?: string;
  userHome?: string;
  artifactRoot?: string;
  scope?: ApplyScope;
  artifactKind?: string;
}

/** RFC-0004: read-only Skill link findings for a project root. */
export function runProjectLinkDiagnostics(projectRoot: string): LinkPatternFinding[] {
  return diagnoseLinkPattern(projectRoot);
}

function printLinkFindings(findings: LinkPatternFinding[]): void {
  if (findings.length === 0) {
    logger.info(t("commands.inspect.link_pattern_none"));
    return;
  }
  logger.info(t("commands.inspect.link_pattern_header", { count: String(findings.length) }));
  for (const finding of findings) {
    const location = finding.target
      ? `${finding.path} -> ${finding.target}`
      : finding.expectedTarget
        ? `${finding.path} -> ${finding.expectedTarget}`
        : finding.path;
    const line = t("commands.inspect.link_pattern_finding", {
      severity: finding.severity,
      code: finding.code,
      path: location,
    });
    if (finding.severity === "error") {
      logger.error(line);
    } else {
      logger.warn(pc.yellow(line));
    }
    logger.log(t("commands.inspect.link_pattern_remediation", { remediation: finding.remediation }));
  }
}

/**
 * The `--extension --diagnostics` slice of `jue inspect`'s target contract
 * (`packages/docs/reference/cli/workflow.md`): resolves an Extension
 * package's npm metadata, loads it in a guarded import, and reports the
 * declared Adapter(s)' capability-support levels. When `applyCheck` is
 * supplied (a resolved project Canonical + its root), also reports whether
 * applying would need changes, be blocked by drift, or be a no-op, via the
 * real Core executor (JUE-108) — read-only, never writes. `--diagnostics`
 * without `--extension` reports project-layer Skill link patterns
 * (RFC-0004). `--capability`/`--preset`/`--target`/`--artifact` filters
 * are not implemented yet; see `implementation-status.md`.
 */
export async function runExtensionDiagnostics(
  pathOrPackage: string,
  options: { cwd?: string; adapter?: string; applyCheck?: ApplyCheckInput } = {},
): Promise<ExtensionDiagnostics> {
  const resolved = resolveExtensionPackage(pathOrPackage, options.cwd ?? process.cwd());
  const diagnostics: ExtensionDiagnostics = {
    name: resolved.name,
    version: resolved.version,
    packageDir: resolved.packageDir,
    packageJsonPath: resolved.packageJsonPath,
    entryPath: resolved.entryPath,
    peerRange: resolved.peerRange,
    hostCoreVersion: resolved.hostCoreVersion,
    issues: resolved.issues,
    adapters: [],
  };

  if (resolved.issues.length > 0) {
    return diagnostics;
  }

  const definition = loadExtensionGuarded(resolved.entryPath);
  diagnostics.adapters = definition.adapters.map((adapter) => ({
    id: adapter.id,
    capabilities: adapter.capabilities,
    metadata: adapter.metadata,
  }));

  if (options.applyCheck) {
    const adapter = options.adapter
      ? definition.adapters.find((candidate) =>
          candidate.id === options.adapter ||
          candidate.metadata?.aliases?.some(
            (alias) => alias.toLowerCase() === options.adapter!.toLowerCase(),
          ),
        )
      : definition.adapters.length === 1
        ? definition.adapters[0]
        : undefined;
    if (!adapter) {
      throw new Error(
        `Select one Adapter with --adapter; available: ${definition.adapters
          .map((candidate) => candidate.id)
          .join(", ")}`,
      );
    }
    const config = options.applyCheck.config ?? {};
    const projectDirectory =
      options.applyCheck.projectDirectory ??
      options.applyCheck.artifactRoot ??
      options.cwd ??
      process.cwd();
    const resolved = resolveAdapterWriteContext(adapter, config, projectDirectory, {
      scope: options.applyCheck.scope,
      artifactKind: options.applyCheck.artifactKind,
      artifactRoot: options.applyCheck.artifactRoot,
      userHome: options.applyCheck.userHome ?? os.homedir(),
      baseDir: options.cwd ?? projectDirectory,
    });
    const { artifactRoot, scope, artifactKind } = resolved;
    const changes = await adapter.write(options.applyCheck.canonical, resolved.writeContext);
    const result = checkExecution(artifactRoot, changes, {
      expectedScope: scope,
    });
    diagnostics.applyReadiness = {
      adapterId: adapter.id,
      scope,
      artifactKind,
      status: result.status,
      pendingCount: result.pending.length,
      conflictCount: result.conflicts.length,
      unauthorizedCount: result.unauthorized.length,
    };
  }

  return diagnostics;
}

export const builder: CommandBuilder = (yargs) =>
  yargs
    .option("assets", { type: "boolean", description: "List local skill names, scopes and other detected Agents", conflicts: ["sync", "extension", "config"] })
    .option("sessions", { type: "boolean", description: "Count recurring topics in local Codex and Claude Code sessions", implies: "assets" })
    .option("history", { description: "List up to 30 commits from the last fetched history", type: "boolean", implies: "sync" })
    .option("sync", { type: "boolean", description: "Show personal sync status on this device" })
    .option("extension", {
      type: "string",
      describe: t("commands.inspect.extension_describe"),
    })
    .option("diagnostics", {
      type: "boolean",
      default: false,
      describe: t("commands.inspect.diagnostics_describe"),
    })
    .option("adapter", {
      type: "string",
      describe: "Select an Adapter from a multi-Adapter Extension",
    })
    .option("config", {
      type: "string",
      describe: t("commands.inspect.config_describe", {
        defaultValue: "Path to ai.config.js or an asset repository directory",
      }),
    });

export const handler = async (argv: Arguments) => {
  if (argv.assets) {
    if (argv.diagnostics) throw new Error("Use --assets separately from --diagnostics.");
    const { discoverAssets } = await import("../discovery");
    const result = discoverAssets(process.cwd(), os.homedir(), process.env, argv.adapter as string | undefined, Boolean(argv.sessions));
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (argv.sync) {
    const { inspectSync, history } = await import("../personal-sync");
    if (argv.history) { process.stdout.write(JSON.stringify(history()) + "\n"); return; }
    const state = inspectSync(Boolean(argv.diagnostics));
    const { base, ...summary } = "base" in state ? state : { ...state, base: {} };
    process.stdout.write(JSON.stringify({ ...summary, managed: Object.keys(base), native: "unconfirmed" }) + "\n");
    return;
  }
  const { extension, diagnostics, adapter, config: configLocation } = argv as unknown as {
    extension?: string;
    diagnostics?: boolean;
    adapter?: string;
    config?: string;
  };
  const resolvedConfigLocation = typeof configLocation === "string" && configLocation.trim()
    ? path.resolve(configLocation.trim())
    : "";
  const configRoot = resolvedConfigLocation
    ? fs.existsSync(resolvedConfigLocation) && fs.statSync(resolvedConfigLocation).isDirectory()
      ? resolvedConfigLocation
      : path.dirname(resolvedConfigLocation)
    : process.cwd();

  try {
    if (diagnostics) {
      printLinkFindings(runProjectLinkDiagnostics(process.cwd()));
    }

    if (!extension) {
      if (!diagnostics) {
        logger.warn(pc.yellow(t("commands.inspect.no_target")));
      }
      return;
    }

    const userConfig: MergedConfig = await loadConfig(resolvedConfigLocation || undefined);
    if (!process.env.AI_JUE_LANG && userConfig.language) {
      await initI18n(userConfig.language);
    }
    const registry = loadCapabilityRegistry(userConfig.extensions ?? [], configRoot);
    const finalConfig = await resolveFinalConfig(userConfig, {
      persistLock: false,
      readOnly: true,
      configRoot,
      baseDir: configRoot,
      registry,
    });
    const applyCheck: ApplyCheckInput = {
      canonical: toCanonicalDocument(
        finalConfig,
        (finalConfig as any)[RESOLVED_EXTENSION_CAPABILITIES],
        registry,
      ),
      config: finalConfig,
      projectDirectory: process.cwd(),
      userHome: os.homedir(),
    };

    const result = await runExtensionDiagnostics(
      extension,
      diagnostics ? { applyCheck, adapter, cwd: configRoot } : { adapter, cwd: configRoot },
    );

    if (result.issues.length > 0) {
      logger.error(pc.red(t("commands.inspect.invalid_extension")));
      for (const issue of result.issues) {
        logger.error(`- ${issue.code}: ${issue.message}`);
      }
      process.exitCode = 2;
      return;
    }

    for (const adapter of result.adapters) {
      logger.info(pc.cyan(t("commands.inspect.adapter_line", { id: adapter.id })));
      for (const [capability, level] of Object.entries(adapter.capabilities)) {
        logger.log(`  ${capability}: ${level}`);
      }
    }

    if (result.applyReadiness) {
      logger.info(
        pc.cyan(
          t("commands.inspect.apply_readiness", {
            id: result.applyReadiness.adapterId,
            status: result.applyReadiness.status,
            pending: result.applyReadiness.pendingCount,
            conflicts: result.applyReadiness.conflictCount,
            unauthorized: result.applyReadiness.unauthorizedCount,
          }),
        ),
      );
    }
  } catch (error: any) {
    logger.error(pc.red(t("commands.inspect.failed", { message: error.message })));
    process.exitCode = 1;
  }
};
