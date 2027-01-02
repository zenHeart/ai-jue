import { combineJson, completeOutputs, observe, planOutputs, type OutputPlan } from "./output-ownership";
import { sharedAssets } from "./shared-assets";
import { moveOutput } from "./output-move";
import { dedicatedWriter, moveSkill, type AssetMove } from "./skill-move";
import type { OwnershipOptions } from "./ownership";
import { excludeGenerated } from "./project-git";
import { planAssetReceipts } from "./selected-skills";
import pc from "picocolors";
import os from "os";
import fs from "node:fs";
import path from "path";
import { isDeepStrictEqual, stripVTControlCharacters } from "node:util";
import {
  applyExecutionBatch,
  hashArtifactContent,
  resolvePathWithinRoot,
  withPreservedFiles,
  flatSkillItems,
  assertConfirmation,
  checkExecution,
  toCanonicalDocument,
  type Adapter,
  type ArtifactChange,
  type ArtifactResult,
  CANONICAL_CAPABILITY_TYPES,
  type CanonicalCapabilityType,
  type ExtensionCapabilityType,
  type CanonicalDocument,
  type CapabilitySupportLevel,
  type Confirmation,
  type ConfirmContext,
  type DriftConflict,
  type ExecutionResult,
  type ExecutionStatus,
  type ApplyScope,
  type CapabilityRegistry,
  type WriteContext,
} from "ai-jue-core";
import {
  adapterConfigKey,
  resolveArtifactKind,
  resolveApplyPluginManifest,
  resolveTargetSelection,
  UnsupportedArtifactKindError,
} from "./artifact-kind";
import { MergedConfig } from "./config";
import { logger } from "./logger";
import { t } from "./i18n";
import { PROJECT_INSTRUCTIONS, RESOLVED_EXTENSION_CAPABILITIES } from "./resolver";
import { adapterPackageName, resolveAdapterAlias } from "./adapter-discovery";
import { bindSelectedAdapterConversions, loadAdapterSelection } from "./extension-loader";
import {
  assertAdapterSupportsScope,
  resolveApplyScope,
  resolveArtifactRoot,
} from "./apply-scope";

export interface RunCoreAdapterOptions {
  selectedSkills?: boolean;
  frozen?: boolean;
  ownership?: OwnershipOptions & { move?: AssetMove };
  dryRun?: boolean;
  check?: boolean;
  /** CLI --artifact override for the current run. */
  artifactKind?: string;
  /** CLI --scope override for the current run. */
  scope?: ApplyScope;
  /** Isolated user root injection for tests; production defaults to os.homedir(). */
  userHome?: string;
  /** Explicit Artifact root for read-only diagnostics. */
  artifactRoot?: string;
  /** Base directory used to resolve delegated Extensions and local packages. */
  baseDir?: string;
  /** Skip unsupported Capability subsets instead of failing the target. */
  skipUnsupported?: boolean;
  registry?: CapabilityRegistry;
  /** Trusted selection used for context-specific conversion binding. */
  adapterSelection?: string;
}

const EXIT_CODE_BY_STATUS: Record<ExecutionStatus, number> = {
  "no-change": 0,
  applied: 0,
  pending: 3,
  "blocked-conflict": 3,
  "blocked-unauthorized": 4,
  "rolled-back": 1,
};

export interface CapabilityDegradationWarning {
  target: string;
  capability: CanonicalCapabilityType | ExtensionCapabilityType;
  level: Exclude<CapabilitySupportLevel, "supported">;
  count: number;
}

export class UnsupportedCapabilityError extends Error {
  readonly exitCode = 2;

  constructor(
    readonly warnings: CapabilityDegradationWarning[],
    message = warnings
      .map((warning) =>
        `Adapter "${warning.target}" does not support capability "${warning.capability}" (${warning.count} item(s))`,
      )
      .join("; "),
  ) {
    super(message);
    this.name = "UnsupportedCapabilityError";
  }
}

function countCanonicalCapabilityItems(
  canonical: CanonicalDocument,
  capability: CanonicalCapabilityType,
): number {
  if (capability === "mcp") {
    return Object.keys(canonical.mcp?.servers ?? {}).length;
  }
  const section = canonical[capability];
  return section ? Object.keys(section).length : 0;
}

/** Test the source before target comparison so an empty read cannot pass a drift check. */
export function hasSourceAssets(canonical: CanonicalDocument): boolean {
  return Boolean(canonical.context?.global?.trim()) ||
    CANONICAL_CAPABILITY_TYPES.some(key => countCanonicalCapabilityItems(canonical, key) > 0) ||
    Object.values(canonical.extensions ?? {}).some(values => Object.keys(values).length > 0);
}

/**
 * Compares non-empty capabilities in the resolved Canonical document against
 * the target Adapter's declared capability matrix so any degraded or
 * unsupported capability is reported explicitly before preview or write.
 */
export function collectCapabilityWarnings(
  adapter: Pick<Adapter, "id" | "capabilities">,
  canonical: CanonicalDocument,
): CapabilityDegradationWarning[] {
  const warnings: CapabilityDegradationWarning[] = [];
  for (const capability of CANONICAL_CAPABILITY_TYPES) {
    const count = countCanonicalCapabilityItems(canonical, capability);
    if (count === 0) continue;
    const level = adapter.capabilities[capability];
    if (level === "degraded" || level === "unsupported") {
      warnings.push({
        target: adapter.id,
        capability,
        level,
        count,
      });
    }
  }
  for (const [namespace, values] of Object.entries(canonical.extensions ?? {})) {
    for (const name of Object.keys(values)) {
      const capability: ExtensionCapabilityType = `${namespace}/${name}`;
      // Extension-owned values are target-private until an Adapter or a
      // version-bound conversion explicitly claims them. Passing an unknown
      // value through would let a writer silently consume a Workflow or other
      // business capability without declaring ownership or confirmation.
      const level = Object.prototype.hasOwnProperty.call(adapter.capabilities, capability)
        ? adapter.capabilities[capability]
        : "unsupported";
      if (level === "degraded" || level === "unsupported") {
        warnings.push({ target: adapter.id, capability, level, count: 1 });
      }
    }
  }
  return warnings;
}

function reportCapabilityWarnings(
  adapter: Pick<Adapter, "id" | "capabilities">,
  canonical: CanonicalDocument,
  skipUnsupported = false,
): CapabilityDegradationWarning[] {
  const warnings = collectCapabilityWarnings(adapter, canonical);
  for (const warning of warnings) {
    const key =
      warning.level === "unsupported"
        ? skipUnsupported
          ? "commands.apply.core.capability_unsupported_skipped"
          : "commands.apply.core.capability_unsupported"
        : "commands.apply.core.capability_degraded";
    logger.warn(
      pc.yellow(
        t(key, {
          target: warning.target,
          capability: warning.capability,
          level: warning.level,
          count: warning.count,
        }),
      ),
    );
  }
  return warnings;
}

function withoutUnsupportedCapabilities(
  canonical: CanonicalDocument,
  warnings: CapabilityDegradationWarning[],
): CanonicalDocument {
  const skipped = new Set(
    warnings
      .filter((warning) => warning.level === "unsupported")
      .map((warning) => warning.capability),
  );
  if (skipped.size === 0) return canonical;
  const projected = { ...canonical };
  for (const capability of CANONICAL_CAPABILITY_TYPES) {
    if (skipped.has(capability)) delete projected[capability];
  }
  if (canonical.extensions) {
    const extensions = Object.fromEntries(
      Object.entries(canonical.extensions).map(([namespace, values]) => [
        namespace,
        Object.fromEntries(Object.entries(values).filter(([name]) =>
          !skipped.has(`${namespace}/${name}`))),
      ]).filter(([, values]) => Object.keys(values).length > 0),
    );
    if (Object.keys(extensions).length) projected.extensions = extensions;
    else delete projected.extensions;
  }
  return projected;
}

const changeMarker: Record<ArtifactChange["kind"], string> = { create: "+", update: "~", delete: "-" };

function describeChange(change: ArtifactChange): string {
  return `${change.kind} ${change.path}`;
}

function describeConflict(conflict: DriftConflict): string {
  return `${conflict.path} (${conflict.reason})`;
}

function resolveArtifactWriter(
  toolsConfig: Record<string, unknown> | undefined,
  adapter: Adapter,
  config: MergedConfig,
  baseDir: string,
  frozen: boolean,
): WriteContext["artifactWriter"] {
  const selection = toolsConfig?.bundleAdapter;
  if (selection === undefined) return undefined;
  if (typeof selection !== "string" || !selection.trim()) {
    throw new Error("tools.bundleAdapter must be a non-empty Extension selection");
  }
  return async (canonical, context) => {
    const selected = selection.trim();
    if (frozen && !config.extensions?.some(entry =>
      adapterPackageName(resolveAdapterAlias(entry, baseDir)) === adapterPackageName(selected)))
      throw new Error("Declare the bundle Adapter in extensions before running --frozen.");
    const delegate = loadAdapterSelection(selected, baseDir);
    if (delegate.id === adapter.id) {
      throw new Error(`Artifact writer cannot delegate back to Adapter "${adapter.id}"`);
    }
    const { toolsConfig: _toolsConfig, artifactWriter: _artifactWriter, ...delegateContext } = context;
    return delegate.write(canonical, {
      ...delegateContext,
      artifactKind: "plugin",
    });
  };
}

function reportPlan(
  adapterName: string,
  plan: { pending: ArtifactChange[]; conflicts: DriftConflict[]; unauthorized: ArtifactChange[] },
  pendingState: "planned" | "applied" = "planned",
): void {
  if (plan.pending.length > 0) {
    logger.info(
      pc.cyan(
        t(`commands.apply.core.${pendingState}`, {
          name: adapterName,
          count: plan.pending.length,
        }),
      ),
    );
    for (const change of plan.pending) {
      logger.log(`  ${changeMarker[change.kind]} ${describeChange(change)}`);
    }
  }
  if (plan.conflicts.length > 0) {
    logger.error(pc.red(t("commands.apply.core.conflict", { name: adapterName })));
    for (const conflict of plan.conflicts) {
      logger.error(`  ! ${describeConflict(conflict)}`);
    }
  }
  if (plan.unauthorized.length > 0) {
    logger.warn(pc.yellow(t("commands.apply.core.unauthorized", { name: adapterName })));
    for (const change of plan.unauthorized) {
      logger.warn(`  ? ${describeChange(change)}`);
    }
  }
  if (plan.pending.length === 0 && plan.conflicts.length === 0 && plan.unauthorized.length === 0) {
    logger.success(pc.green(t("commands.apply.core.no_change", { name: adapterName })));
  }
}

const MAX_CONFIRMATION_EVIDENCE_LENGTH = 300;

const EVIDENCE_SECRET_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  // PEM private key blocks (closed or truncated).
  [/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g, "[REDACTED]"],
  [/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*/g, "[REDACTED]"],
  // Credentials embedded in URL authority or sensitive query parameters.
  [/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^/@\s"']+:[^/@\s"']+@/g, "$1[REDACTED]@"],
  [/([?&](?:access_?token|api_?key|auth|password|secret|token)=)[^&\s"'#]+/gi, "$1[REDACTED]"],
  // Authorization schemes with literal tokens (preserving `${VAR}` / `${user_config.KEY}` placeholders).
  [/\b(Bearer|Basic|Token|SSWS)\s+(?!\$\{[A-Za-z0-9_.]+\})[^\s"',;}\]]+/gi, "$1 [REDACTED]"],
  // Known provider key prefixes, JWTs, and access tokens.
  [/\bsk-(?:(?:live|test|proj|ant|or|svcacct)[-_][A-Za-z0-9_-]{3,}|[A-Za-z0-9_-]{8,})\b/g, "[REDACTED]"],
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{6,}\b/g, "[REDACTED]"],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})\b/g, "[REDACTED]"],
  [/\bgl(?:pat|oas|rt)-[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]"],
  [/\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g, "[REDACTED]"],
  [/\bA(?:KIA|SIA)[0-9A-Z]{16}\b/g, "[REDACTED]"],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED]"],
  [/\b(?:npm|hf)_[A-Za-z0-9]{16,}\b/g, "[REDACTED]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED]"],
  // Generic sensitive key=value / key: value pairs (preserving placeholders and already-redacted values).
  [
    /(\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|secret(?:[_-]?key)?|password|passwd|private[_-]?key|client[_-]?secret|authorization|cookie|token)["']?\s*[:=]\s*["']?)(?!\$\{[A-Za-z0-9_.]+\}|\[REDACTED\]|(?:Bearer|Basic|Token|SSWS)\s+(?:\$\{[A-Za-z0-9_.]+\}|\[REDACTED\]))([^\s"',;}\]]+)/gi,
    "$1[REDACTED]",
  ],
];

/**
 * Sanitizes Adapter confirmation evidence before printing it to the terminal:
 * strips ANSI/control characters, redacts potential secrets, collapses
 * multiline output to a concise summary, and enforces a maximum length.
 */
function sanitizeConfirmationEvidence(raw: string): string {
  let sanitized = stripVTControlCharacters(raw);
  for (const [pattern, replacement] of EVIDENCE_SECRET_PATTERNS) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  sanitized = sanitized
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (sanitized.length > MAX_CONFIRMATION_EVIDENCE_LENGTH) {
    return `${sanitized.slice(0, MAX_CONFIRMATION_EVIDENCE_LENGTH - 3)}...`;
  }
  return sanitized;
}

async function confirmTarget(
  adapter: Adapter,
  results: ArtifactResult[],
  context: ConfirmContext,
): Promise<Confirmation> {
  const confirmation = await adapter.confirm(results, context);
  assertConfirmation(confirmation);
  if (confirmation.target !== adapter.id) {
    throw new Error(
      `Adapter "${adapter.id}" returned confirmation for "${confirmation.target}"`,
    );
  }
  if (confirmation.status === "confirmed") {
    logger.success(pc.green(t("commands.apply.core.confirmed", { name: adapter.id })));
  } else if (confirmation.status === "unconfirmed") {
    logger.warn(pc.yellow(t("commands.apply.core.unconfirmed", { name: adapter.id })));
    const evidence = confirmation.evidence ? sanitizeConfirmationEvidence(confirmation.evidence) : "";
    if (evidence) {
      logger.warn(pc.dim(`  ${evidence}`));
    }
  } else {
    logger.error(pc.red(t("commands.apply.core.confirm_failed", { name: adapter.id })));
    const evidence = confirmation.evidence ? sanitizeConfirmationEvidence(confirmation.evidence) : "";
    if (evidence) {
      logger.error(pc.dim(`  ${evidence}`));
    }
  }
  return confirmation;
}

export interface PreparedCoreAdapter {
  adapter: Adapter;
  adapterName: string;
  artifactRoot: string;
  scope: ApplyScope;
  artifactKind: string;
  changes: ArtifactChange[];
  preserved?: ReadonlyMap<string, string>;
  writer?: string;
  outputs?: OutputPlan;
  planReceipts?: (preview: boolean) => ReturnType<typeof planAssetReceipts>;
  capabilityWarnings: CapabilityDegradationWarning[];
  extensionValues?: CanonicalDocument["extensions"];
  confirmContext: ConfirmContext;
}

export interface ResolvedAdapterWriteContext {
  artifactRoot: string;
  scope: ApplyScope;
  artifactKind: string;
  writeContext: WriteContext;
}

/**
 * Resolves the target environment once for both apply and inspect. Keeping
 * this in one place prevents diagnostics from drifting away from real writes.
 */
export function resolveAdapterWriteContext(
  adapter: Adapter,
  config: MergedConfig,
  outputDir: string,
  options: RunCoreAdapterOptions,
): ResolvedAdapterWriteContext {
  const adapterName = adapter.id;
  const configKey = adapterConfigKey(adapterName, adapter.metadata);
  const targetSelection = resolveTargetSelection(config, adapterName, adapter.metadata);
  const scope = resolveApplyScope(options.scope, targetSelection?.scope);
  assertAdapterSupportsScope(adapterName, adapter.supportedScopes, scope);
  const artifactRoot = options.artifactRoot !== undefined
    ? path.resolve(options.artifactRoot)
    : resolveArtifactRoot(scope, outputDir, options.userHome ?? os.homedir());
  const artifactKind = resolveArtifactKind({
    adapterName,
    metadata: adapter.metadata,
    cliArtifact: options.artifactKind,
    config,
  });
  if (scope === "user" && !["project", "workspace"].includes(artifactKind)) {
    throw new UnsupportedArtifactKindError(
      adapterName,
      artifactKind,
      ["project", "workspace"],
      `Adapter "${adapterName}" cannot apply artifact kind "${artifactKind}" in user scope. ` +
        "User scope supports only native project/workspace artifacts.",
    );
  }

  const toolsConfig = (config as Record<string, any>)?.tools?.[configKey];
  const pluginManifest = resolveApplyPluginManifest(
    config as Record<string, unknown>,
    adapterName,
    artifactKind,
  );
  const artifactWriter = resolveArtifactWriter(
    toolsConfig,
    adapter,
    config,
    options.baseDir ?? process.cwd(),
    Boolean(options.frozen),
  );
  const writeContext: WriteContext = {
    artifactRoot,
    scope,
    artifactKind,
    toolsConfig: toolsConfig && Object.keys(toolsConfig).length > 0 ? toolsConfig : undefined,
    artifactWriter,
    pluginManifest,
  };
  return { artifactRoot, scope, artifactKind, writeContext };
}

/** Project-native instructions already contain the user text. Keep diagnostics and writes identical. */
export function instructionsForTarget(
  adapter: Adapter, config: MergedConfig, target: WriteContext, canonical: CanonicalDocument,
): CanonicalDocument {
  const source = Reflect.get(config, PROJECT_INSTRUCTIONS);
  if (!source || source.root !== target.artifactRoot || target.scope !== "project" ||
      !adapter.metadata?.readsProjectInstructions || !["project", "workspace"].includes(target.artifactKind ?? "project"))
    return canonical;
  // A direct source already supplies the shared text in place. Only composed
  // presets have a separate managed contribution (including an explicit reset).
  return { ...canonical, context: { ...canonical.context, global: source.managed } };
}

/** Computes one Adapter's changes without applying them. */
export async function prepareCoreAdapter(
  adapter: Adapter,
  config: MergedConfig,
  outputDir: string,
  options: RunCoreAdapterOptions,
): Promise<PreparedCoreAdapter> {
  const adapterName = adapter.id;
  const { artifactRoot, scope, artifactKind, writeContext } = resolveAdapterWriteContext(
    adapter,
    config,
    outputDir,
    options,
  );

  if (options.registry && options.adapterSelection) {
    adapter = bindSelectedAdapterConversions(adapter, options.adapterSelection,
      options.baseDir ?? process.cwd(), writeContext, options.registry, Boolean(options.frozen));
  }

  logger.info(
    pc.dim(
      `adapter=${adapterName} scope=${scope} root=${artifactRoot} artifact=${artifactKind}`,
    ),
  );

  const extensionValues = (config as any)[RESOLVED_EXTENSION_CAPABILITIES] as
    | Record<string, Record<string, unknown>>
    | undefined;
  const canonical = instructionsForTarget(adapter, config, writeContext, toCanonicalDocument(
    config as unknown as Record<string, unknown>,
    extensionValues,
    options.registry,
  ));
  const skipUnsupported = Boolean(options.skipUnsupported) ||
    resolveTargetSelection(config, adapterName, adapter.metadata)?.onUnsupported === "skip";
  const capabilityWarnings = reportCapabilityWarnings(adapter, canonical, skipUnsupported);
  const unsupported = capabilityWarnings.filter((warning) => warning.level === "unsupported");
  if (unsupported.length > 0 && !skipUnsupported) {
    const capabilities = unsupported
      .map((warning) => `${warning.capability} (${warning.count} item(s))`)
      .join(", ");
    const message = t("commands.apply.core.capability_unsupported_error", {
      target: adapter.id,
      capabilities,
    });
    logger.error(pc.red(message));
    throw new UnsupportedCapabilityError(unsupported, message);
  }
  const projectedCanonical = skipUnsupported
    ? withoutUnsupportedCapabilities(canonical, capabilityWarnings)
    : canonical;
  // A writer may consume or normalize its input in place. Keep the requested values independent.
  const requestedExtensions = structuredClone(projectedCanonical.extensions);
  const preserved = new Map<string, string>();
  const keepFile = (relative: string, bytes?: string | Buffer) => {
    const file = resolvePathWithinRoot(artifactRoot, relative, { rejectSymlinks: true });
    const hash = hashArtifactContent(bytes ?? fs.readFileSync(file));
    if (preserved.has(relative) && preserved.get(relative) !== hash) conflict(relative, adapter.id, adapter.id);
    preserved.set(relative, hash);
  };
  const ownership = options.ownership && {
    ...options.ownership,
    writer: dedicatedWriter(adapter, writeContext, options.adapterSelection, options.baseDir, config.extensions),
  };
  const layout = adapter.metadata?.skillRoots;
  const dir = !layout?.categorized && layout?.[scope];
  const outputs: OutputPlan | undefined = ownership && ["project", "workspace"].includes(artifactKind) ? {
    root: artifactRoot, scope, owner: ownership, adapter: adapter.id, selected: Boolean(options.selectedSkills),
    outputs: [], skills: dir && !ownership.writer
      ? Object.keys(flatSkillItems(projectedCanonical.skills ?? {})).map(name => dir + "/" + name) : [],
  } : undefined;
  const changes = await withPreservedFiles(
    (file, bytes) => keepFile(path.relative(artifactRoot, file), bytes),
    () => adapter.write(projectedCanonical, {
      ...writeContext, keepFile: relative => keepFile(relative), ...(skipUnsupported && { skipUnsupported }),
    }),
    outputs && ((file, keys, value) => observe(outputs, file, keys, value)),
  );
  if (outputs) completeOutputs(outputs, changes, options.adapterSelection, options.baseDir);
  // A target may fold other capabilities into the source instructions.
  // Reject that feedback before creating receipts or applying any target.
  const source = Reflect.get(config, PROJECT_INSTRUCTIONS);
  if (source?.from && changes.some(change =>
    path.resolve(artifactRoot, change.path) === path.resolve(source.root, "AGENTS.md"))) {
    conflict("AGENTS.md", source.from, adapter.id);
  }
  // Delay runtime enrollment until all selected targets agree on shared output.
  const planReceipts = ownership && ((preview: boolean) => planAssetReceipts(
    adapter, projectedCanonical, writeContext, changes, ownership,
    preview, Boolean(options.selectedSkills),
  ));

  return {
    adapter,
    adapterName,
    artifactRoot,
    scope,
    artifactKind,
    changes,
    preserved: new Map(preserved),
    outputs,
    writer: ownership?.writer,
    planReceipts,
    capabilityWarnings,
    extensionValues: requestedExtensions,
    confirmContext: { artifactRoot, scope, artifactKind },
  };
}

/**
 * A successful write or empty plan alone does not establish convergence for an
 * Extension capability: a target can silently ignore a value it cannot convert.
 * Verify only the requested entries through the existing Canonical read contract.
 */
async function checkExtensionReadback(prepared: PreparedCoreAdapter): Promise<boolean> {
  const requested = Object.entries(prepared.extensionValues ?? {}).flatMap(([namespace, values]) =>
    Object.entries(values).map(([name, value]) => ({ namespace, name, value })),
  );
  if (!requested.length) return true;

  let mismatched: typeof requested;
  try {
    const observed = await prepared.adapter.read(prepared.confirmContext);
    mismatched = requested.filter(({ namespace, name, value }) => {
      const actual = observed.extensions?.[namespace];
      return !actual || !Object.prototype.hasOwnProperty.call(actual, name) || !isDeepStrictEqual(actual[name], value);
    });
  } catch {
    // Do not print target data or an arbitrary Extension error containing it.
    logger.error(pc.red(t("commands.apply.core.extension_check_read_failed", {
      target: prepared.adapterName,
      capabilities: requested.map(({ namespace, name }) => `${namespace}/${name}`).join(", "),
    })));
    return false;
  }
  if (!mismatched.length) return true;
  logger.error(pc.red(t("commands.apply.core.extension_check_unverified", {
    target: prepared.adapterName,
    capabilities: mismatched.map(({ namespace, name }) => `${namespace}/${name}`).join(", "),
  })));
  return false;
}

/**
 * Executes a previously prepared Adapter plan. Preparation and execution are
 * separate so a multi-target apply can validate every target before writing.
 */
export async function runPreparedCoreAdapter(
  prepared: PreparedCoreAdapter,
  options: RunCoreAdapterOptions,
  appliedResult?: ExecutionResult,
): Promise<number> {
  const { adapter, adapterName, artifactRoot, scope, artifactKind, changes, confirmContext } = prepared;

  if (options.dryRun || options.check) {
    checkPreserved([prepared]);
    const migration = prepared.planReceipts?.(true);
    if (migration?.backups.length)
      reportPlan(adapterName, checkExecution(migration.root, migration.backups, migration.options));
    const result = checkExecution(artifactRoot, [...changes, ...(migration?.removals ?? [])], { expectedScope: scope });
    if (options.check && result.status === "no-change" && !(await checkExtensionReadback(prepared))) {
      process.exitCode = 1;
      return 1;
    }
    if (prepared.outputs && !prepared.outputs.owner.provider && !options.check && result.status === "no-change")
      await sharedAssets(prepared.outputs);
    reportPlan(adapterName, result);
    // A preview alone is informational. An explicit check must still report drift.
    if (!options.check) {
      process.exitCode = 0;
      return 0;
    }
    let exitCode = EXIT_CODE_BY_STATUS[result.status];
    if (result.status === "no-change") {
      const confirmation = await confirmTarget(adapter, [], { artifactRoot, scope, artifactKind });
      if (confirmation.status === "failed") exitCode = 1;
    }
    process.exitCode = exitCode;
    return exitCode;
  }

  const result = appliedResult ?? (await executePrepared([prepared]))[0];
  reportPlan(adapterName, result, result.status === "applied" ? "applied" : "planned");
  if (result.status === "rolled-back") {
    logger.error(
      pc.red(t("commands.apply.core.rolled_back", { name: adapterName, message: result.error ?? "" })),
    );
  } else if (result.status === "applied" || result.status === "no-change") {
    const confirmation = await confirmTarget(adapter, result.results, {
      ...confirmContext,
    });
    if (confirmation.status === "failed") {
      process.exitCode = 1;
      return 1;
    }
  }
  const exitCode = EXIT_CODE_BY_STATUS[result.status];
  process.exitCode = exitCode;
  return exitCode;
}

function conflict(file: string, first: string, second: string): never {
  throw new Error(t("commands.apply.core.shared_conflict", { file, first, second }));
}

/** A reader with no delta still needs the current instruction block. Otherwise
 * successive applies can alternate between two incompatible versions. */
function checkSharedInstructions(plans: PreparedCoreAdapter[]): void {
  const readers = new Map<string, { target: string; hash?: string | null }>();
  for (const { adapter, artifactRoot, scope, artifactKind, changes } of plans) {
    if (scope !== "project" || !adapter.metadata?.readsProjectInstructions ||
        !["project", "workspace"].includes(artifactKind)) continue;
    const file = path.resolve(artifactRoot, "AGENTS.md");
    const hash = changes.find(change => path.resolve(artifactRoot, change.path) === file)?.afterHash;
    const prior = readers.get(file);
    if (prior && prior.hash !== hash) conflict("AGENTS.md", prior.target, adapter.id);
    readers.set(file, { target: adapter.id, hash });
  }
}

/** An empty delta can still claim a shared output. Bind every observation to
 * the actual host root, then recheck bytes while rollback is still possible. */
function checkPreserved(plans: PreparedCoreAdapter[]): void {
  const held = new Map<string, string>();
  for (const { artifactRoot, adapter, preserved } of plans) {
    for (const [relative, hash] of preserved ?? []) {
      const file = resolvePathWithinRoot(artifactRoot, relative, { rejectSymlinks: true });
      if (!fs.existsSync(file) || hashArtifactContent(fs.readFileSync(file)) !== hash)
        throw new Error(t("commands.apply.preserved_changed", { file: relative, adapter: adapter.id }));
      held.set(fs.realpathSync.native(file), adapter.id);
    }
  }
  if (!held.size) return;
  for (const { artifactRoot, adapter, changes } of plans) {
    for (const change of changes) {
      const file = resolvePathWithinRoot(artifactRoot, change.path, { rejectSymlinks: true });
      if (!fs.existsSync(file)) continue;
      const actual = fs.realpathSync.native(file);
      const reader = held.get(actual);
      if (reader) conflict(change.path, reader, adapter.id);
      if (change.kind === "delete") {
        for (const [child, owner] of held)
          if (child.startsWith(actual + path.sep)) conflict(change.path, owner, adapter.id);
      }
    }
  }
}

/** Validate the same physical paths for previews, checks and writes. Keep each
 * target's original changes for its own read-only report. */
export async function executePrepared(plans: PreparedCoreAdapter[], readOnly = false): Promise<ExecutionResult[]> {
  const outputs = plans.flatMap(plan => plan.outputs ?? []);
  checkSharedInstructions(plans);
  checkPreserved(plans);
  if (plans.length > 1) {
    for (const plan of plans) {
      if (!plan.preserved?.size && !plan.changes.length && !plan.outputs?.outputs.length)
        logger.warn(t("commands.apply.preserved_unknown", { adapter: plan.adapter.id }));
    }
  }
  const json = new Map<string, ArtifactChange[]>();
  for (const { changes, artifactRoot } of plans) {
    for (const change of changes) {
      if (change.ownership !== "merged-keys" || !/\.json$/i.test(change.path)) continue;
      const file = path.resolve(artifactRoot, change.path);
      json.set(file, [...json.get(file) ?? [], change]);
    }
  }
  const combined = new Map<ArtifactChange, ArtifactChange>();
  for (const [file, group] of json) {
    const claims = outputs.flatMap(plan => plan.outputs.filter(item => path.resolve(plan.root, item.file) === file));
    if (!claims.length || group.length < 2) continue;
    const root = outputs.find(plan => plan.outputs.includes(claims[0]))!.root;
    const merged = combineJson(root, group, claims);
    for (const change of group) combined.set(change, merged);
  }
  const seen = new Map<string, ArtifactChange>();
  const unique = (root: string, changes: ArtifactChange[]) => changes.filter(change => {
    const file = path.resolve(root, change.path);
    const prior = seen.get(file);
    if (!prior) {
      seen.set(file, change);
      return true;
    }
    if (prior.beforeHash !== change.beforeHash || prior.afterHash !== change.afterHash ||
        prior.scope !== change.scope || prior.ownership !== change.ownership ||
        prior.requiresApproval !== change.requiresApproval)
      conflict(change.path, prior.target, change.target);
    return false;
  });
  const entries = plans.map(({ artifactRoot, changes, scope }) => ({
    root: artifactRoot, changes: unique(artifactRoot, changes.map(change => combined.get(change) ?? change)), options: { expectedScope: scope },
  }));
  const tracked = planOutputs(outputs, readOnly);
  if (readOnly) return [];
  const receipts = plans.map(plan => plan.planReceipts?.(false));
  // Write verified backups before changing the live starter, in the same rollback batch.
  const backups: typeof entries = [];
  for (const [index, receipt] of receipts.entries()) {
    if (!receipt) continue;
    if (receipt.backups.length) {
      backups.push({ ...receipt, changes: unique(receipt.root, receipt.backups) });
      const entry = entries[index];
      entry.changes.push(...unique(entry.root, receipt.removals));
    }
    entries.push({ ...receipt, changes: unique(receipt.root, receipt.changes) });
  }
  for (const entry of tracked) if (entry.changes.length) entries.push(entry);
  const batch = await applyExecutionBatch([...backups, ...entries], async () => {
    // Keep all snapshots, including receipt writes, until every target has
    // demonstrated Canonical convergence. This is not native confirmation.
    for (const plan of plans) {
      if (!(await checkExtensionReadback(plan))) {
        throw new Error("Extension capability readback failed");
      }
    }
    checkPreserved(plans);
    for (const entry of tracked) entry.verify();
  });
  if (batch.length && batch.every(result => result.status === "rolled-back")) {
    return batch.slice(backups.length, backups.length + plans.length);
  }
  for (const [index, backup] of backups.entries()) {
    if (!["applied", "no-change"].includes(batch[index].status))
      throw new Error("Could not back up the starter. Review " + backup.root);
    reportPlan("jue", batch[index], "applied");
  }
  const results = batch.slice(backups.length);
  if (results.slice(plans.length).some(result => !["applied", "no-change"].includes(result.status)))
    throw new Error("Could not record the asset baseline. Review the runtime directory.");
  if (results.every(result => result.status === "applied" || result.status === "no-change")) {
    for (const [index, receipt] of receipts.entries()) {
      if (!receipt?.generated.length) continue;
      try {
        excludeGenerated(plans[index].artifactRoot, receipt.generated);
      } catch {
        logger.warn("Generated assets were saved. Review local Git exclusions before committing.");
      }
    }
  }
  return results.slice(0, plans.length);
}

/**
 * Runs `jue apply`'s Core-driven path for one Adapter. Multi-target callers
 * use `prepareCoreAdapter` and the batch executor to validate all targets
 * before any artifact is written.
 */
export async function runCoreAdapter(
  adapter: Adapter,
  config: MergedConfig,
  outputDir: string,
  options: RunCoreAdapterOptions,
): Promise<number> {
  const prepared = await prepareCoreAdapter(adapter, config, outputDir, options);
  const move = options.ownership?.move;
  if (prepared.outputs && (move || options.dryRun || options.check)) planOutputs([prepared.outputs], true);
  if (move && options.ownership) {
    if (!move.restore || move.output) {
      if (prepared.changes.length || prepared.planReceipts?.(true)?.removals.length ||
          !await checkExtensionReadback(prepared))
        throw new Error("Apply and verify pending updates before moving an asset.");
      checkPreserved([prepared]);
    }
    if (move.output) {
      if (!prepared.outputs) throw new Error("Select a mapped workspace output.");
      if (move.detach) return sharedAssets(prepared.outputs, move);
      return moveOutput(move, prepared.outputs, prepared.preserved);
    }
    return moveSkill(move, prepared, config, { ...options.ownership, writer: prepared.writer });
  }
  return runPreparedCoreAdapter(prepared, options);
}
